import { isAdminSession } from "@/lib/admin";
import { buildAvWorkbook } from "@/lib/av/excel";

export const dynamic = "force-dynamic";

/** All of AV Collections as an Excel workbook. Admin only, like the rest of /av. */
export async function GET() {
  if (!(await isAdminSession())) return new Response("Admin only.", { status: 403 });
  const book = await buildAvWorkbook();
  const buffer = await book.xlsx.writeBuffer();
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="AV-Collections-${ist}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
