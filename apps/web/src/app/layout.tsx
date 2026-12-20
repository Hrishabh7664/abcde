import "../styles/base.css";
export const metadata = { title: "Guild · TSDCEM" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
