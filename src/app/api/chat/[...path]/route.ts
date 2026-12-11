import { NextRequest } from "next/server";
import { proxyChatRequest } from "../proxy";

export async function GET(req: NextRequest) { return proxyChatRequest(req); }
export async function POST(req: NextRequest) { return proxyChatRequest(req); }
export async function PUT(req: NextRequest) { return proxyChatRequest(req); }
export async function PATCH(req: NextRequest) { return proxyChatRequest(req); }
export async function DELETE(req: NextRequest) { return proxyChatRequest(req); }
