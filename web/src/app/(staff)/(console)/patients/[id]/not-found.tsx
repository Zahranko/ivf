import Link from "next/link";
import { Icon } from "@/components/Icon";

export default function NotFound() {
  return (
    <div className="page">
      <div className="card empty">
        <Icon name="search" size={30} />
        <h3>This patient doesn&apos;t exist</h3>
        <p>The link may be old, or the number in it mistyped.</p>
        <Link className="btn" href="/dashboard">
          Back to patients
        </Link>
      </div>
    </div>
  );
}
