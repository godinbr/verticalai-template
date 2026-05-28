// Layout minimal pour les pages d'impression — pas de sidebar, pas de nav
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
