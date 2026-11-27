import { redirect } from "next/navigation";

export default async function CheckoutRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/alloc/${id}`);
}
