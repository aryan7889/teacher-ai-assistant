import { bearer } from "@/lib/voice/server/session";
import { signedAddress } from "@/lib/voice/server/signed-address";

export async function GET(request: Request, { params }: RouteContext<"/api/sarvam/[...path]">) {
  return signedAddress(bearer(request), (await params).path.join("/"), new URL(request.url).searchParams);
}
