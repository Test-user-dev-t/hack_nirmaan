import Link from "next/link";
import { Alert } from "@/components/ui/alert";

export function LoadProblem({ problem, href }: { problem: string; href?: string }) {
  return (
    <Alert variant="error" role="alert">
      <p>{problem}</p>
      {href ? <Link href={href} className="font-semibold underline underline-offset-2">Back to progress</Link> : null}
    </Alert>
  );
}
