import Image from "next/image";
import { DEFAULT_MAINTENANCE_MESSAGE } from "@/lib/maintenance-mode";

export function MaintenanceNotice({ message }: { message: string | null }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-5 py-16 text-center">
      <Image src="/logo.png" alt="Badge" width={120} height={30} className="mb-8 h-8 w-auto object-contain" />
      <h1 className="mb-3 text-[22px] font-semibold text-slate-900">Site en maintenance</h1>
      <p className="w-full min-w-0 max-w-md whitespace-pre-line break-words text-sm text-slate-600">
        {message || DEFAULT_MAINTENANCE_MESSAGE}
      </p>
      <p className="mt-4 text-sm text-slate-500">Nous revenons très rapidement.</p>
    </main>
  );
}
