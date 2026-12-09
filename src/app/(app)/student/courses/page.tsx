import { Suspense } from "react";
import { catalogueSelection } from "@/src/features/courses/catalogue/catalogue-entry";
import { CatalogueView } from "@/src/features/courses/catalogue/components/catalogue-view";

export const metadata = { title: "Courses" };

export default function Page({ searchParams }: PageProps<"/student/courses">) {
  return (
    <Suspense fallback={null}>
      <Catalogue searchParams={searchParams} />
    </Suspense>
  );
}

async function Catalogue({ searchParams }: Pick<PageProps<"/student/courses">, "searchParams">) {
  const { view } = await searchParams;
  return <CatalogueView initialView={catalogueSelection(view)} />;
}
