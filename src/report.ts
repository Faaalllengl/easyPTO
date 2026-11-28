import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";

export type ReportInterval = { fromCentiPk: number; toCentiPk: number };
export type ReportArea = { id: string; kind: "main" | "bridge" | "custom"; name: string; intervals: ReportInterval[] };
export type ReportSegment = { workAreaId: string; fromCentiPk: number; toCentiPk: number; workDate: string; note: string | null };
export type ReportLayer = {
  id: string; code: string; name: string; color: string; baseLayerId: string | null;
  planPercent: number | null; planDate: string | null; workAreaIds: string[]; segments: ReportSegment[];
  workAreaLengthCentiPk: number; coveredLengthCentiPk: number; remainingLengthCentiPk: number;
  progressPercent: number; planDeltaPp: number | null; coveredIntervals: ReportInterval[]; frontLengthCentiPk: number;
  frontIntervals: ReportInterval[];
};
export type ReportExclusion = {
  id: string; name: string; intervals: ReportInterval[]; reason: string;
  appliesToLayerIds: string[]; workAreaIds: string[];
};
export type ReportSnapshot = {
  project: { id: string; name: string; routeStart: number; routeEnd: number };
  calculationVersion: string; bridgeEnabled: boolean; bridgeAreaId: string | null;
  workAreas: ReportArea[]; exclusions: ReportExclusion[]; layers: ReportLayer[];
  summary: { workAreaLengthCentiPk: number; coveredLengthCentiPk: number; remainingLengthCentiPk: number; progressPercent: number; layersBehindPlan: number };
};
export type ConstructionReportSnapshot = {
  project: { id: string; name: string; address: string };
  progressPercent: number;
  lines: Array<{
    id: string; name: string; unit: "pieces" | "meters" | "kilometers" | "square_meters" | "cubic_meters" | "kilograms" | "tonnes";
    plannedAmount: number; completedAmount: number; progressPercent: number;
    entries: Array<{ id: string; amount: number; happenedAt: string }>;
  }>;
};
export type AsphaltReportSnapshot = {
  project: { id: string; name: string; routeStart: number; routeEnd: number };
  routeLengthM: number; coveredLengthM: number; remainingLengthM: number; progressPercent: number; totalVolumeM3: number;
  densityTM3: number | null; totalMassTonnes: number | null;
  segments: Array<{ id: string; fromCentiPk: number; toCentiPk: number; widthM: number; endWidthM: number; segmentType: "constant" | "transition"; transitionSide: "both" | "left" | "right"; thicknessCm: number; volumeM3: number }>;
};

const pk = (centiPk: number) => (centiPk / 100).toFixed(2).replace(".", ",");
const km = (centiPk: number) => centiPk / 1000;
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const safeFilePart = (value: string) => value.replace(/[<>:"/\\|?*]/g, "_").replace(/[. ]+$/g, "").trim() || "Объект";
const filenameBase = (snapshot: ReportSnapshot) => `${safeFilePart(snapshot.project.name)}_${today()}`;
const constructionFilenameBase = (snapshot: ConstructionReportSnapshot) => `${safeFilePart(snapshot.project.name)}_строительство_${today()}`;
const asphaltFilenameBase = (snapshot: AsphaltReportSnapshot) => `${safeFilePart(snapshot.project.name)}_асфальт_${today()}`;
const constructionUnitLabel = (unit: ConstructionReportSnapshot["lines"][number]["unit"]) => ({
  pieces: "шт.", meters: "м", kilometers: "км", square_meters: "м²", cubic_meters: "м³", kilograms: "кг", tonnes: "т",
}[unit]);
const constructionDate = (value: string) => new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));

async function saveBytes(fileName: string, extension: "xlsx" | "docx", bytes: Uint8Array) {
  const path = await save({
    defaultPath: `${fileName}.${extension}`,
    filters: [{ name: extension === "xlsx" ? "Книга Excel" : "Документ Word", extensions: [extension] }],
  });
  if (!path) return false;
  await invoke("save_export_file", { path, bytes: Array.from(bytes) });
  return true;
}

export async function exportExcel(snapshot: ReportSnapshot) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "easyPTO";
  workbook.created = new Date();
  workbook.subject = `Слои дорожной одежды · расчёт ${snapshot.calculationVersion}`;

  const summary = workbook.addWorksheet("Сводка", { views: [{ state: "frozen", ySplit: 1 }] });
  summary.columns = [{ width: 31 }, { width: 28 }, { width: 20 }, { width: 18 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }];
  summary.addRow(["easyPTO · Слои дорожной одежды"]);
  summary.mergeCells("A1:H1");
  summary.getRow(1).font = { bold: true, size: 16, color: { argb: "FF21343B" } };
  summary.addRows([
    ["Объект", snapshot.project.name],
    ["Трасса, ПК", `${pk(snapshot.project.routeStart)} – ${pk(snapshot.project.routeEnd)}`],
    ["Длина трассы, км", km(snapshot.project.routeEnd - snapshot.project.routeStart)],
    ["Дата отчёта", today()],
    ["Версия расчёта", snapshot.calculationVersion],
    ["Выполнение, %", snapshot.summary.progressPercent],
    ["Выполнено, км·слоёв", km(snapshot.summary.coveredLengthCentiPk)],
    ["Рабочая область, км·слоёв", km(snapshot.summary.workAreaLengthCentiPk)],
    ["Осталось, км·слоёв", km(snapshot.summary.remainingLengthCentiPk)],
    ["Слоёв ниже плана", snapshot.summary.layersBehindPlan],
    ["Мост", snapshot.bridgeEnabled ? "Включён" : "Выключен"],
  ]);
  summary.addRow([]);
  const layerHeader = summary.addRow(["Слой", "Рабочая область, км", "Факт, км", "Факт, %", "План, %", "Дата плана", "Δ, п.п.", "Фронт, км"]);
  layerHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  layerHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315F59" } };
  snapshot.layers.forEach((layer) => summary.addRow([
    layer.name, km(layer.workAreaLengthCentiPk), km(layer.coveredLengthCentiPk), layer.progressPercent,
    layer.planPercent, layer.planDate ?? "—", layer.planDeltaPp, km(layer.frontLengthCentiPk),
  ]));
  summary.addRow([]);
  const exclusionHeader = summary.addRow(["Исключения", "Диапазон ПК", "Причина", "Слои", "Области"]);
  exclusionHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  exclusionHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF6F6957" } };
  if (snapshot.exclusions.length) snapshot.exclusions.forEach((item) => summary.addRow([
    item.name,
    item.intervals.map((interval) => `${pk(interval.fromCentiPk)}–${pk(interval.toCentiPk)}`).join(", "),
    item.reason,
    item.appliesToLayerIds.map((id) => snapshot.layers.find((layer) => layer.id === id)?.name ?? id).join(", "),
    item.workAreaIds.map((id) => snapshot.workAreas.find((area) => area.id === id)?.name ?? id).join(", "),
  ]));
  else summary.addRow(["Нет исключённых диапазонов"]);
  summary.eachRow((row) => row.eachCell((cell) => { cell.alignment = { vertical: "top", wrapText: true }; }));
  summary.getColumn(2).numFmt = "0.00";
  summary.getColumn(3).numFmt = "0.00";
  summary.getColumn(4).numFmt = "0.0";
  summary.getColumn(5).numFmt = "0.0";
  summary.getColumn(7).numFmt = "+0.0;-0.0;0.0";
  summary.getColumn(8).numFmt = "0.00";
  summary.getCell(4, 2).numFmt = "0.000";

  const segments = workbook.addWorksheet("Участки", { views: [{ state: "frozen", ySplit: 1 }] });
  segments.columns = [
    { header: "Слой", key: "layer", width: 25 }, { header: "Рабочая область", key: "area", width: 22 },
    { header: "От, ПК", key: "from", width: 13 }, { header: "До, ПК", key: "to", width: 13 },
    { header: "Длина, км", key: "length", width: 13 }, { header: "Дата выполнения", key: "date", width: 17 },
    { header: "Комментарий", key: "note", width: 42 }, { header: "Статус области", key: "status", width: 23 },
  ];
  const segmentHeader = segments.getRow(1);
  segmentHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  segmentHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315F59" } };
  snapshot.layers.forEach((layer) => layer.segments.forEach((segment) => {
    const area = snapshot.workAreas.find((item) => item.id === segment.workAreaId);
    segments.addRow({
      layer: layer.name,
      area: area?.name ?? "Рабочая область",
      from: segment.fromCentiPk / 100,
      to: segment.toCentiPk / 100,
      length: km(segment.toCentiPk - segment.fromCentiPk),
      date: segment.workDate,
      note: segment.note ?? "",
      status: area?.kind === "bridge" && !snapshot.bridgeEnabled ? "Сохранён · мост отключён" : "Сохранён",
    });
  }));
  for (const column of [segments.getColumn("from"), segments.getColumn("to")]) column.numFmt = "0.00";
  segments.getColumn("length").numFmt = "0.00";
  segments.autoFilter = { from: "A1", to: "H1" };
  const bytes = await workbook.xlsx.writeBuffer();
  return saveBytes(filenameBase(snapshot), "xlsx", new Uint8Array(bytes));
}

export async function exportWord(snapshot: ReportSnapshot) {
  const { BorderStyle, Document, HeadingLevel, PageOrientation, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } = await import("docx");
  const cell = (text: string, header = false) => new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, bold: header })] })],
    shading: header ? { type: ShadingType.SOLID, color: "315F59" } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
  });
  const table = (headers: string[], rows: string[][]) => new Table({
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((item) => cell(item, true)) }),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: headers.map((_, index) => cell(row[index] ?? "—")) })),
    ],
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      bottom: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      left: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      right: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" },
    },
  });
  const bridge = snapshot.workAreas.find((area) => area.id === snapshot.bridgeAreaId);
  const children = [
    new Paragraph({ text: "Отчёт по слоям дорожной одежды", heading: HeadingLevel.TITLE }),
    new Paragraph({ text: snapshot.project.name, heading: HeadingLevel.HEADING_1 }),
    new Paragraph(`Трасса: ПК ${pk(snapshot.project.routeStart)} – ${pk(snapshot.project.routeEnd)} · ${(snapshot.project.routeEnd - snapshot.project.routeStart) / 1000} км`),
    new Paragraph(`Дата формирования: ${new Date().toLocaleDateString("ru-RU")} · Версия расчёта: ${snapshot.calculationVersion}`),
    new Paragraph({ text: "Сводка", heading: HeadingLevel.HEADING_1 }),
    table(["Показатель", "Значение"], [
      ["Выполнение по слоям", `${snapshot.summary.progressPercent.toFixed(1).replace(".", ",")}%`],
      ["Выполнено", `${km(snapshot.summary.coveredLengthCentiPk).toFixed(2).replace(".", ",")} км·слоёв`],
      ["Рабочая область", `${km(snapshot.summary.workAreaLengthCentiPk).toFixed(2).replace(".", ",")} км·слоёв`],
      ["Осталось", `${km(snapshot.summary.remainingLengthCentiPk).toFixed(2).replace(".", ",")} км·слоёв`],
      ["Ниже плана", `${snapshot.summary.layersBehindPlan} слоёв`],
      ["Мост", snapshot.bridgeEnabled && bridge ? `Включён · ${bridge.intervals.map((range) => `${pk(range.fromCentiPk)}–${pk(range.toCentiPk)} ПК`).join(", ")}` : "Выключен"],
    ]),
    new Paragraph({ text: "План и факт по слоям", heading: HeadingLevel.HEADING_1 }),
    table(["Слой", "Факт, %", "Факт, км", "План, %", "Дата плана", "Δ, п.п.", "Фронт, км"], snapshot.layers.map((layer) => [
      layer.name, `${layer.progressPercent.toFixed(1).replace(".", ",")}%`, km(layer.coveredLengthCentiPk).toFixed(2).replace(".", ","),
      layer.planPercent === null ? "—" : `${layer.planPercent.toFixed(1).replace(".", ",")}%`, layer.planDate ?? "—",
      layer.planDeltaPp === null ? "—" : layer.planDeltaPp.toFixed(1).replace(".", ","), km(layer.frontLengthCentiPk).toFixed(2).replace(".", ","),
    ])),
    new Paragraph({ text: "Участки работ", heading: HeadingLevel.HEADING_1 }),
    table(["Слой", "От, ПК", "До, ПК", "Длина, км", "Дата", "Область", "Комментарий"], snapshot.layers.flatMap((layer) => layer.segments.map((segment) => [
      layer.name, pk(segment.fromCentiPk), pk(segment.toCentiPk), km(segment.toCentiPk - segment.fromCentiPk).toFixed(2).replace(".", ","),
      segment.workDate, snapshot.workAreas.find((area) => area.id === segment.workAreaId)?.name ?? "—", segment.note ?? "—",
    ]))),
    new Paragraph({ text: "Исключённые диапазоны", heading: HeadingLevel.HEADING_1 }),
    table(["Название", "Диапазон, ПК", "Причина", "Слои", "Области"], snapshot.exclusions.map((item) => [
      item.name, item.intervals.map((range) => `${pk(range.fromCentiPk)}–${pk(range.toCentiPk)}`).join(", "), item.reason,
      item.appliesToLayerIds.map((id) => snapshot.layers.find((layer) => layer.id === id)?.name ?? id).join(", "),
      item.workAreaIds.map((id) => snapshot.workAreas.find((area) => area.id === id)?.name ?? id).join(", "),
    ])),
  ];
  if (!snapshot.exclusions.length) children.push(new Paragraph("Исключённых диапазонов нет."));
  const doc = new Document({
    creator: "easyPTO", title: `Отчёт · ${snapshot.project.name}`, subject: `Расчёт ${snapshot.calculationVersion}`,
    sections: [{ properties: { page: { size: { orientation: PageOrientation.LANDSCAPE } } }, children }],
  });
  const blob = await Packer.toBlob(doc);
  return saveBytes(filenameBase(snapshot), "docx", new Uint8Array(await blob.arrayBuffer()));
}

export async function exportConstructionExcel(snapshot: ConstructionReportSnapshot) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "easyPTO";
  workbook.created = new Date();
  workbook.subject = `Строительство автомобильной дороги · ${snapshot.project.name}`;

  const summary = workbook.addWorksheet("Сводка", { views: [{ state: "frozen", ySplit: 1 }] });
  summary.columns = [{ width: 34 }, { width: 28 }, { width: 20 }, { width: 18 }, { width: 18 }];
  summary.addRow(["easyPTO · Строительство автомобильной дороги"]);
  summary.mergeCells("A1:E1");
  summary.getRow(1).font = { bold: true, size: 16, color: { argb: "FF21343B" } };
  summary.addRows([
    ["Объект", snapshot.project.name],
    ["Адрес", snapshot.project.address || "—"],
    ["Дата отчёта", today()],
    ["Общий прогресс, %", snapshot.progressPercent],
    [],
  ]);
  const lineHeader = summary.addRow(["Линия работ", "Ед. изм.", "План", "Выполнено", "Прогресс, %"]);
  lineHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  lineHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315F59" } };
  snapshot.lines.forEach((line) => summary.addRow([line.name, constructionUnitLabel(line.unit), line.plannedAmount, line.completedAmount, line.progressPercent]));
  summary.eachRow((row) => row.eachCell((cell) => { cell.alignment = { vertical: "top", wrapText: true }; }));
  summary.getColumn(5).numFmt = "0.0";
  const entries = workbook.addWorksheet("Записи выполнения", { views: [{ state: "frozen", ySplit: 1 }] });
  entries.columns = [{ header: "Линия работ", key: "line", width: 34 }, { header: "Объём", key: "amount", width: 16 }, { header: "Ед. изм.", key: "unit", width: 14 }, { header: "Дата и время", key: "date", width: 22 }];
  const entryHeader = entries.getRow(1);
  entryHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  entryHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315F59" } };
  snapshot.lines.forEach((line) => line.entries.forEach((entry) => entries.addRow({ line: line.name, amount: entry.amount, unit: constructionUnitLabel(line.unit), date: constructionDate(entry.happenedAt) })));
  entries.autoFilter = { from: "A1", to: "D1" };
  const bytes = await workbook.xlsx.writeBuffer();
  return saveBytes(constructionFilenameBase(snapshot), "xlsx", new Uint8Array(bytes));
}

export async function exportConstructionWord(snapshot: ConstructionReportSnapshot) {
  const { BorderStyle, Document, HeadingLevel, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } = await import("docx");
  const cell = (text: string, header = false) => new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, bold: header })] })],
    shading: header ? { type: ShadingType.SOLID, color: "315F59" } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
  });
  const table = (headers: string[], rows: string[][]) => new Table({
    rows: [new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((item) => cell(item, true)) }),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: headers.map((_, index) => cell(row[index] ?? "—")) }))],
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" }, bottom: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      left: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" }, right: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" }, insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" },
    },
  });
  const children = [
    new Paragraph({ text: "Отчёт о выполнении работ", heading: HeadingLevel.TITLE }),
    new Paragraph({ text: snapshot.project.name, heading: HeadingLevel.HEADING_1 }),
    new Paragraph(`Адрес: ${snapshot.project.address || "—"}`),
    new Paragraph(`Дата формирования: ${new Date().toLocaleDateString("ru-RU")}`),
    new Paragraph({ text: "Общий прогресс", heading: HeadingLevel.HEADING_1 }),
    table(["Показатель", "Значение"], [["Выполнение по объекту", `${snapshot.progressPercent.toFixed(1).replace(".", ",")}%`], ["Линий работ", String(snapshot.lines.length)]]),
    new Paragraph({ text: "Выполнение по линиям", heading: HeadingLevel.HEADING_1 }),
    table(["Линия", "Ед. изм.", "План", "Выполнено", "Прогресс"], snapshot.lines.map((line) => [line.name, constructionUnitLabel(line.unit), String(line.plannedAmount), String(line.completedAmount), `${line.progressPercent.toFixed(1).replace(".", ",")}%`])),
    new Paragraph({ text: "Записи выполнения", heading: HeadingLevel.HEADING_1 }),
    table(["Линия", "Объём", "Ед. изм.", "Дата и время"], snapshot.lines.flatMap((line) => line.entries.map((entry) => [line.name, String(entry.amount), constructionUnitLabel(line.unit), constructionDate(entry.happenedAt)]))),
  ];
  const doc = new Document({
    creator: "easyPTO", title: `Отчёт о выполнении работ · ${snapshot.project.name}`,
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  return saveBytes(constructionFilenameBase(snapshot), "docx", new Uint8Array(await blob.arrayBuffer()));
}

export async function exportAsphaltExcel(snapshot: AsphaltReportSnapshot) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "easyPTO";
  workbook.created = new Date();
  workbook.subject = `Укладка асфальта · ${snapshot.project.name}`;

  const summary = workbook.addWorksheet("Сводка", { views: [{ state: "frozen", ySplit: 1 }] });
  summary.columns = [{ width: 32 }, { width: 24 }];
  summary.addRow(["easyPTO · Уложенное асфальтовое покрытие"]);
  summary.mergeCells("A1:B1");
  summary.getRow(1).font = { bold: true, size: 16, color: { argb: "FF21343B" } };
  summary.addRows([
    ["Объект", snapshot.project.name],
    ["Маршрут, ПК", `${pk(snapshot.project.routeStart)} – ${pk(snapshot.project.routeEnd)}`],
    ["Длина дороги, м", snapshot.routeLengthM],
    ["Дата отчёта", today()],
    ["Уложено, м", snapshot.coveredLengthM],
    ["Осталось, м", snapshot.remainingLengthM],
    ["Покрытие, %", snapshot.progressPercent],
    ["Площадь покрытия, м²", snapshot.segments.reduce((total, segment) => total + (segment.toCentiPk - segment.fromCentiPk) * ((segment.widthM + segment.endWidthM) / 2), 0)],
    ["Плотность асфальта, т/м³", snapshot.densityTM3 ?? "—"],
    ["Уложено асфальта, м³", snapshot.totalVolumeM3],
    ["Масса асфальта, т", snapshot.totalMassTonnes ?? "—"],
    ["Количество отрезков", snapshot.segments.length],
  ]);
  summary.eachRow((row) => row.eachCell((cell) => { cell.alignment = { vertical: "top", wrapText: true }; }));
  summary.getCell(4, 2).numFmt = "0.00";
  summary.getCell(6, 2).numFmt = "0.0";
  summary.getCell(7, 2).numFmt = "0.0";
  summary.getCell(8, 2).numFmt = "0.0";
  summary.getCell(9, 2).numFmt = "0.000";
  summary.getCell(10, 2).numFmt = "0.000";
  summary.getCell(11, 2).numFmt = "0.000";
  summary.getCell(12, 2).numFmt = "0.000";

  const segments = workbook.addWorksheet("Участки асфальта", { views: [{ state: "frozen", ySplit: 1 }] });
  segments.columns = [
    { header: "№", key: "index", width: 8 }, { header: "От, ПК", key: "from", width: 14 },
    { header: "До, ПК", key: "to", width: 14 }, { header: "Длина, м", key: "length", width: 15 },
    { header: "Ширина в начале, м", key: "widthStart", width: 18 }, { header: "Ширина в конце, м", key: "widthEnd", width: 18 },
    { header: "Тип перехода", key: "type", width: 16 }, { header: "Сторона", key: "side", width: 16 },
    { header: "Толщина, см", key: "thickness", width: 16 }, { header: "Площадь, м²", key: "area", width: 15 },
    { header: "Объём, м³", key: "volume", width: 15 }, { header: "Масса, т", key: "mass", width: 15 },
  ];
  const header = segments.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315F59" } };
  snapshot.segments.forEach((segment, index) => segments.addRow({
    index: index + 1, from: segment.fromCentiPk / 100, to: segment.toCentiPk / 100,
    length: segment.toCentiPk - segment.fromCentiPk, widthStart: segment.widthM, widthEnd: segment.endWidthM,
    type: segment.segmentType === "transition" ? "Переход" : "Постоянная ширина",
    side: segment.segmentType === "transition" ? (segment.transitionSide === "both" ? "Обе стороны" : segment.transitionSide === "left" ? "Левая сторона" : "Правая сторона") : "—",
    thickness: segment.thicknessCm, area: (segment.toCentiPk - segment.fromCentiPk) * ((segment.widthM + segment.endWidthM) / 2), volume: segment.volumeM3,
    mass: snapshot.densityTM3 === null ? "—" : segment.volumeM3 * snapshot.densityTM3,
  }));
  for (const key of ["from", "to", "length", "widthStart", "widthEnd", "thickness"]) segments.getColumn(key).numFmt = "0.00";
  segments.getColumn("area").numFmt = "0.000";
  segments.getColumn("volume").numFmt = "0.000";
  segments.getColumn("mass").numFmt = "0.000";
  segments.autoFilter = { from: "A1", to: "L1" };
  const bytes = await workbook.xlsx.writeBuffer();
  return saveBytes(asphaltFilenameBase(snapshot), "xlsx", new Uint8Array(bytes));
}

export async function exportAsphaltWord(snapshot: AsphaltReportSnapshot) {
  const { BorderStyle, Document, HeadingLevel, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } = await import("docx");
  const cell = (text: string, header = false) => new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, bold: header })] })],
    shading: header ? { type: ShadingType.SOLID, color: "315F59" } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
  });
  const table = (headers: string[], rows: string[][]) => new Table({
    rows: [new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((item) => cell(item, true)) }),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: headers.map((_, index) => cell(row[index] ?? "—")) }))],
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" }, bottom: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      left: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" }, right: { style: BorderStyle.SINGLE, size: 3, color: "D7DFDF" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" }, insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "E5EAEA" },
    },
  });
  const children = [
    new Paragraph({ text: "Отчёт по укладке асфальта", heading: HeadingLevel.TITLE }),
    new Paragraph({ text: snapshot.project.name, heading: HeadingLevel.HEADING_1 }),
    new Paragraph(`Маршрут: ПК ${pk(snapshot.project.routeStart)} – ${pk(snapshot.project.routeEnd)} · ${snapshot.routeLengthM.toLocaleString("ru-RU")} м`),
    new Paragraph(`Дата формирования: ${new Date().toLocaleDateString("ru-RU")}`),
    new Paragraph({ text: "Сводка", heading: HeadingLevel.HEADING_1 }),
    table(["Показатель", "Значение"], [
      ["Уложено", `${snapshot.coveredLengthM.toLocaleString("ru-RU")} м`],
      ["Осталось", `${snapshot.remainingLengthM.toLocaleString("ru-RU")} м`],
      ["Покрытие дороги", `${snapshot.progressPercent.toFixed(1).replace(".", ",")}%`],
      ["Площадь покрытия", `${snapshot.segments.reduce((total, segment) => total + (segment.toCentiPk - segment.fromCentiPk) * ((segment.widthM + segment.endWidthM) / 2), 0).toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} м²`],
      ["Плотность асфальта", snapshot.densityTM3 === null ? "не задана" : `${snapshot.densityTM3.toFixed(3).replace(".", ",")} т/м³`],
      ["Уложено асфальта", `${snapshot.totalVolumeM3.toFixed(3).replace(".", ",")} м³`],
      ["Масса асфальта", snapshot.totalMassTonnes === null ? "—" : `${snapshot.totalMassTonnes.toFixed(3).replace(".", ",")} т`],
      ["Количество отрезков", String(snapshot.segments.length)],
    ]),
    new Paragraph({ text: "Участки асфальта", heading: HeadingLevel.HEADING_1 }),
    table(["№", "От, ПК", "До, ПК", "Длина, м", "Ширина в начале, м", "Ширина в конце, м", "Тип / сторона", "Толщина, см", "Площадь, м²", "Объём, м³", "Масса, т"], snapshot.segments.map((segment, index) => [
      String(index + 1), pk(segment.fromCentiPk), pk(segment.toCentiPk),
      (segment.toCentiPk - segment.fromCentiPk).toLocaleString("ru-RU"),
      segment.widthM.toFixed(2).replace(".", ","), segment.endWidthM.toFixed(2).replace(".", ","),
      segment.segmentType === "transition" ? `Переход · ${segment.transitionSide === "both" ? "обе стороны" : segment.transitionSide === "left" ? "левая сторона" : "правая сторона"}` : "Постоянная ширина",
      segment.thicknessCm.toFixed(2).replace(".", ","),
      ((segment.toCentiPk - segment.fromCentiPk) * ((segment.widthM + segment.endWidthM) / 2)).toFixed(3).replace(".", ","), segment.volumeM3.toFixed(3).replace(".", ","),
      snapshot.densityTM3 === null ? "—" : (segment.volumeM3 * snapshot.densityTM3).toFixed(3).replace(".", ","),
    ])),
  ];
  if (!snapshot.segments.length) children.push(new Paragraph("Асфальтовых отрезков пока нет."));
  const doc = new Document({ creator: "easyPTO", title: `Отчёт по укладке асфальта · ${snapshot.project.name}`, sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  return saveBytes(asphaltFilenameBase(snapshot), "docx", new Uint8Array(await blob.arrayBuffer()));
}
