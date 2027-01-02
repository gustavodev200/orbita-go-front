import { ObjectivePage } from "@/features/objectives/objective-page";

export default async function MetaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ObjectivePage key={id} id={id} />;
}
