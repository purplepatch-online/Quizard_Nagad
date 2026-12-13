import AppClientLayout from "../../components/AppClientLayout/AppClientLayout";

// These routes share server-side auth and upload/server-action infrastructure.
// Keep them on the Node runtime in production instead of an edge runtime that
// cannot reliably execute the storage dependencies.
export const runtime = 'nodejs';

export default function MainLayout({ children }) {
  return <AppClientLayout>{children}</AppClientLayout>;
}
