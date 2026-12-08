declare module "exceljs/dist/exceljs.min.js" {
  import type { Workbook } from "exceljs";

  const ExcelJS: { Workbook: typeof Workbook };
  export = ExcelJS;
}
