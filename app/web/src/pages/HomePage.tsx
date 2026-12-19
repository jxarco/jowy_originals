import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TOOL_SECTIONS } from '@/lib/tools'

export function HomePage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Inicio" meta={<p className="text-muted-foreground">Elige una de las herramientas para empezar.</p>} />
      {TOOL_SECTIONS.map((group) => (
        <section key={group.label} className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">{group.label}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {group.tools.map((tool) => (
              <Link key={tool.path} to={tool.path}>
                <Card className="h-full transition-colors hover:bg-accent">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <tool.icon className="size-4" />
                      {tool.title}
                    </CardTitle>
                    <CardDescription>{tool.description}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
