import { connection } from "next/server";
import { getReport } from "@/lib/report/report";

export async function GET() {
  await connection();
  return Response.json(getReport());
}
