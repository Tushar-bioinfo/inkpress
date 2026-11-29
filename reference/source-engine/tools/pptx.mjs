import fs from 'node:fs';
import path from 'node:path';
import { zip } from './zip.mjs';

const SLIDE_W = 12192000; // 13.333... in (16:9 widescreen)
const SLIDE_H = 6858000;  // 7.5 in
const NOTES_W = 6858000;
const NOTES_H = 9144000;

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';

const REL_OFFICE_DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const REL_CORE_PROPS = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';
const REL_EXT_PROPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties';
const REL_SLIDE_MASTER = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster';
const REL_NOTES_MASTER = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster';
const REL_SLIDE_LAYOUT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout';
const REL_SLIDE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide';
const REL_NOTES_SLIDE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide';
const REL_THEME = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme';
const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const REL_PRES_PROPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps';
const REL_VIEW_PROPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps';
const REL_TABLE_STYLES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles';

function esc(value) {
  return String(value ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeHex(color) {
  const s = String(color || '#F4ECDD').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return (s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toUpperCase();
  }
  return 'F4ECDD';
}

function textParagraphs(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  return lines
    .map((line) => (
      line.length > 0
        ? `<a:p><a:r><a:rPr lang="en-US"/><a:t>${esc(line)}</a:t></a:r></a:p>`
        : '<a:p><a:endParaRPr lang="en-US"/></a:p>'
    ))
    .join('');
}

function relsXml(items) {
  const rows = items
    .map((it) => `<Relationship Id="${esc(it.id)}" Type="${esc(it.type)}" Target="${esc(it.target)}"/>`)
    .join('');
  return `${XML_DECL}<Relationships xmlns="${NS_RELS}">${rows}</Relationships>`;
}

function contentTypesXml(slideCount) {
  const overrides = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.theme+xml"/>',
    '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>',
    '<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>',
    '<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>',
    '<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
  ];
  for (let i = 1; i <= slideCount; i++) {
    overrides.push(
      `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
      `<Override PartName="/ppt/notesSlides/notesSlide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
    );
  }
  return (
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="png" ContentType="image/png"/>'
    + overrides.join('')
    + '</Types>'
  );
}

function corePropsXml(firstTitle) {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return (
    `${XML_DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"`
    + ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"'
    + ' xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${esc(firstTitle || '')}</dc:title>`
    + '<dc:creator>Inkpress</dc:creator>'
    + '<cp:lastModifiedBy>Inkpress</cp:lastModifiedBy>'
    + '<cp:revision>1</cp:revision>'
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>`
    + `<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>`
    + '</cp:coreProperties>'
  );
}

function appPropsXml(slides) {
  const count = slides.length;
  const titles = slides.map((s, idx) => `<vt:lpstr>${esc(s.title || `Slide ${idx + 1}`)}</vt:lpstr>`).join('');
  return (
    `${XML_DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"`
    + ' xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">'
    + '<Application>Inkpress</Application>'
    + '<PresentationFormat>On-screen Show (16:9)</PresentationFormat>'
    + `<Slides>${count}</Slides>`
    + `<Notes>${count}</Notes>`
    + '<HiddenSlides>0</HiddenSlides>'
    + '<ScaleCrop>false</ScaleCrop>'
    + '<HeadingPairs><vt:vector size="4" baseType="variant">'
    + '<vt:variant><vt:lpstr>Theme</vt:lpstr></vt:variant><vt:variant><vt:i4>1</vt:i4></vt:variant>'
    + `<vt:variant><vt:lpstr>Slide Titles</vt:lpstr></vt:variant><vt:variant><vt:i4>${count}</vt:i4></vt:variant>`
    + '</vt:vector></HeadingPairs>'
    + `<TitlesOfParts><vt:vector size="${1 + count}" baseType="lpstr"><vt:lpstr>Inkpress</vt:lpstr>${titles}</vt:vector></TitlesOfParts>`
    + '<LinksUpToDate>false</LinksUpToDate>'
    + '<SharedDoc>false</SharedDoc>'
    + '<HyperlinksChanged>false</HyperlinksChanged>'
    + '<AppVersion>16.0000</AppVersion>'
    + '</Properties>'
  );
}

function themeXml(paperHex) {
  return (
    `${XML_DECL}<a:theme xmlns:a="${NS_A}" name="Inkpress">`
    + '<a:themeElements>'
    + '<a:clrScheme name="Inkpress">'
    + '<a:dk1><a:srgbClr val="1B1B1B"/></a:dk1>'
    + `<a:lt1><a:srgbClr val="${paperHex}"/></a:lt1>`
    + '<a:dk2><a:srgbClr val="2E2D2B"/></a:dk2>'
    + '<a:lt2><a:srgbClr val="EAE1CF"/></a:lt2>'
    + '<a:accent1><a:srgbClr val="D1495B"/></a:accent1>'
    + '<a:accent2><a:srgbClr val="2B6CB0"/></a:accent2>'
    + '<a:accent3><a:srgbClr val="2F855A"/></a:accent3>'
    + '<a:accent4><a:srgbClr val="6B7280"/></a:accent4>'
    + '<a:accent5><a:srgbClr val="D97706"/></a:accent5>'
    + '<a:accent6><a:srgbClr val="7C3AED"/></a:accent6>'
    + '<a:hlink><a:srgbClr val="2B6CB0"/></a:hlink>'
    + '<a:folHlink><a:srgbClr val="6B7280"/></a:folHlink>'
    + '</a:clrScheme>'
    + '<a:fontScheme name="Inkpress">'
    + '<a:majorFont><a:latin typeface="Helvetica Neue"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>'
    + '<a:minorFont><a:latin typeface="Helvetica Neue"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>'
    + '</a:fontScheme>'
    + '<a:fmtScheme name="Inkpress">'
    + '<a:fillStyleLst>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '</a:fillStyleLst>'
    + '<a:lnStyleLst>'
    + '<a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'
    + '<a:ln w="25400" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'
    + '<a:ln w="38100" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'
    + '</a:lnStyleLst>'
    + '<a:effectStyleLst>'
    + '<a:effectStyle><a:effectLst/></a:effectStyle>'
    + '<a:effectStyle><a:effectLst/></a:effectStyle>'
    + '<a:effectStyle><a:effectLst/></a:effectStyle>'
    + '</a:effectStyleLst>'
    + '<a:bgFillStyleLst>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    + '</a:bgFillStyleLst>'
    + '</a:fmtScheme>'
    + '</a:themeElements>'
    + '<a:objectDefaults/>'
    + '<a:extraClrSchemeLst/>'
    + '</a:theme>'
  );
}

function slideMasterXml(paperHex) {
  return (
    `${XML_DECL}<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">`
    + '<p:cSld>'
    + `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${paperHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
    + '<p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="457200" y="-685800"/><a:ext cx="11277600" cy="571500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
    + '</p:sp>'
    + '</p:spTree>'
    + '</p:cSld>'
    + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
    + '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>'
    + '<p:txStyles>'
    + '<p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="2400"/></a:lvl1pPr></p:titleStyle>'
    + '<p:bodyStyle><a:lvl1pPr algn="l"><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle>'
    + '<p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:otherStyle>'
    + '</p:txStyles>'
    + '</p:sldMaster>'
  );
}

function slideLayoutXml() {
  return (
    `${XML_DECL}<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="titleOnly" preserve="1">`
    + '<p:cSld name="Title Only">'
    + '<p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="457200" y="-685800"/><a:ext cx="11277600" cy="571500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
    + '</p:sp>'
    + '</p:spTree>'
    + '</p:cSld>'
    + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>'
    + '</p:sldLayout>'
  );
}

function notesMasterXml() {
  return (
    `${XML_DECL}<p:notesMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">`
    + '<p:cSld>'
    + '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>'
    + '<p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="685800" y="685800"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + '</p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3" sz="quarter"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
    + '</p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="4" name="Slide Number Placeholder 3"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" idx="5" sz="quarter"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="4572000" y="8572500"/><a:ext cx="1828800" cy="457200"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle><a:lvl1pPr algn="r"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
    + '</p:sp>'
    + '</p:spTree>'
    + '</p:cSld>'
    + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
    + '<p:notesStyle><a:lvl1pPr marL="0" algn="l"><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle>'
    + '</p:notesMaster>'
  );
}

function presentationXml(slideRids) {
  const sldIds = slideRids
    .map((rid, idx) => `<p:sldId id="${256 + idx}" r:id="${rid}"/>`)
    .join('');
  return (
    `${XML_DECL}<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" saveSubsetFonts="1" autoCompressPictures="0">`
    + '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'
    + '<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>'
    + `<p:sldIdLst>${sldIds}</p:sldIdLst>`
    + `<p:sldSz cx="${SLIDE_W}" cy="${SLIDE_H}"/>`
    + `<p:notesSz cx="${NOTES_W}" cy="${NOTES_H}"/>`
    + '<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:defaultTextStyle>'
    + '</p:presentation>'
  );
}

function slideXml(index, slide, paperHex) {
  return (
    `${XML_DECL}<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">`
    + '<p:cSld>'
    + `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${paperHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
    + '<p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + '<p:sp>'
    + '<p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="457200" y="-685800"/><a:ext cx="11277600" cy="571500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + `<p:txBody><a:bodyPr/><a:lstStyle/>${textParagraphs(slide.title || '')}</p:txBody>`
    + '</p:sp>'
    + '<p:pic>'
    + `<p:nvPicPr><p:cNvPr id="3" name="Picture ${index}" descr="${esc(slide.alt || '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + '<p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'
    + `<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SLIDE_W}" cy="${SLIDE_H}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>`
    + '</p:pic>'
    + '</p:spTree>'
    + '</p:cSld>'
    + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>'
    + '</p:sld>'
  );
}

function notesSlideXml(notes) {
  return (
    `${XML_DECL}<p:notes xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">`
    + '<p:cSld>'
    + '<p:spTree>'
    + '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
    + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3" sz="quarter"/></p:nvPr></p:nvSpPr><p:spPr/>'
    + `<p:txBody><a:bodyPr/><a:lstStyle/>${textParagraphs(notes || '')}</p:txBody>`
    + '</p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="4" name="Slide Number Placeholder 3"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" idx="5" sz="quarter"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>'
    + '</p:spTree>'
    + '</p:cSld>'
    + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>'
    + '</p:notes>'
  );
}

function presPropsXml() {
  return `${XML_DECL}<p:presProps xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"/>`;
}

function viewPropsXml() {
  return (
    `${XML_DECL}<p:viewProps xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">`
    + '<p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr>'
    + '<p:slideViewPr><p:cSldViewPr><p:cViewPr><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:cSldViewPr></p:slideViewPr>'
    + '</p:viewProps>'
  );
}

function tableStylesXml() {
  return `${XML_DECL}<a:tblStyleLst xmlns:a="${NS_A}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;
}

/**
 * Write a 16:9 PowerPoint deck (.pptx) from PNG slides, with off-canvas accessible titles and speaker notes.
 * @param {{slides: Array<{png: Buffer | Uint8Array, title?: string, notes?: string, alt?: string}>, outPath: string, paper?: string}} opts
 * @returns {Buffer}
 */
export function writePptx({ slides, outPath, paper = '#F4ECDD' }) {
  if (!Array.isArray(slides) || slides.length === 0) {
    throw new Error('writePptx: slides must be a non-empty array');
  }
  if (!outPath) {
    throw new Error('writePptx: outPath is required');
  }

  const paperHex = normalizeHex(paper);
  const presRels = [
    { id: 'rId1', type: REL_SLIDE_MASTER, target: 'slideMasters/slideMaster1.xml' },
    { id: 'rId2', type: REL_NOTES_MASTER, target: 'notesMasters/notesMaster1.xml' },
    { id: 'rId3', type: REL_THEME, target: 'theme/theme1.xml' },
    { id: 'rId4', type: REL_PRES_PROPS, target: 'presProps.xml' },
    { id: 'rId5', type: REL_VIEW_PROPS, target: 'viewProps.xml' },
    { id: 'rId6', type: REL_TABLE_STYLES, target: 'tableStyles.xml' },
  ];

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml(slides.length) },
    {
      name: '_rels/.rels',
      data: relsXml([
        { id: 'rId1', type: REL_OFFICE_DOC, target: 'ppt/presentation.xml' },
        { id: 'rId2', type: REL_CORE_PROPS, target: 'docProps/core.xml' },
        { id: 'rId3', type: REL_EXT_PROPS, target: 'docProps/app.xml' },
      ]),
    },
    { name: 'docProps/core.xml', data: corePropsXml(slides[0]?.title || '') },
    { name: 'docProps/app.xml', data: appPropsXml(slides) },
    { name: 'ppt/presProps.xml', data: presPropsXml() },
    { name: 'ppt/viewProps.xml', data: viewPropsXml() },
    { name: 'ppt/tableStyles.xml', data: tableStylesXml() },
    { name: 'ppt/theme/theme1.xml', data: themeXml(paperHex) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: slideMasterXml(paperHex) },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      data: relsXml([
        { id: 'rId1', type: REL_SLIDE_LAYOUT, target: '../slideLayouts/slideLayout1.xml' },
        { id: 'rId2', type: REL_THEME, target: '../theme/theme1.xml' },
      ]),
    },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: slideLayoutXml() },
    {
      name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      data: relsXml([
        { id: 'rId1', type: REL_SLIDE_MASTER, target: '../slideMasters/slideMaster1.xml' },
      ]),
    },
    { name: 'ppt/notesMasters/notesMaster1.xml', data: notesMasterXml() },
    {
      name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels',
      data: relsXml([
        { id: 'rId1', type: REL_THEME, target: '../theme/theme1.xml' },
      ]),
    },
  ];

  const slideRids = [];
  for (let i = 0; i < slides.length; i++) {
    const n = i + 1;
    const slide = slides[i];
    if (!slide || !(Buffer.isBuffer(slide.png) || slide.png instanceof Uint8Array)) {
      throw new Error(`writePptx: slide ${n} png must be a Buffer or Uint8Array`);
    }
    const rid = `rId${7 + i}`;
    slideRids.push(rid);
    presRels.push({ id: rid, type: REL_SLIDE, target: `slides/slide${n}.xml` });

    entries.push(
      { name: `ppt/media/image${n}.png`, data: slide.png },
      { name: `ppt/slides/slide${n}.xml`, data: slideXml(n, slide, paperHex) },
      {
        name: `ppt/slides/_rels/slide${n}.xml.rels`,
        data: relsXml([
          { id: 'rId1', type: REL_SLIDE_LAYOUT, target: '../slideLayouts/slideLayout1.xml' },
          { id: 'rId2', type: REL_IMAGE, target: `../media/image${n}.png` },
          { id: 'rId3', type: REL_NOTES_SLIDE, target: `../notesSlides/notesSlide${n}.xml` },
        ]),
      },
      { name: `ppt/notesSlides/notesSlide${n}.xml`, data: notesSlideXml(slide.notes) },
      {
        name: `ppt/notesSlides/_rels/notesSlide${n}.xml.rels`,
        data: relsXml([
          { id: 'rId1', type: REL_NOTES_MASTER, target: '../notesMasters/notesMaster1.xml' },
          { id: 'rId2', type: REL_SLIDE, target: `../slides/slide${n}.xml` },
        ]),
      },
    );
  }

  entries.push(
    { name: 'ppt/presentation.xml', data: presentationXml(slideRids) },
    { name: 'ppt/_rels/presentation.xml.rels', data: relsXml(presRels) },
  );

  const buf = zip(entries);
  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, buf);
  return buf;
}
