import { notFound } from "next/navigation";

export default function RootPage() {
  // The platform is school-first: the root is not a public school directory.
  // The first school is reached through /pincelmagico.
  notFound();
}
