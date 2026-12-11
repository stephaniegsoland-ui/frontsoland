import { NextRequest } from "next/server";
import { proxyChatRequest } from "./proxy";

export async function GET(req: NextRequest) { return proxyChatRequest(req); }
export async function POST(req: NextRequest) { return proxyChatRequest(req); }
