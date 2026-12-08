import { redirect } from "next/navigation";

/** "Próximos vídeos" virou o kanban da própria página de Vídeos. */
export default function ProximosRedirect() {
  redirect("/videos#proximos");
}
