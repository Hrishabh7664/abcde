import Landing from "../../features/auth/Landing";
import { defaultDomain } from "@guild/shared/src/auth";
export const dynamic = "force-dynamic";
export default function Login() {
  return <Landing domain={process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain} />;
}
