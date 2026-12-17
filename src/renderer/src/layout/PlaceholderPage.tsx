import { pages, type Page } from './navigation'

export function PlaceholderPage({ page }: { page: Page }) {
  const { icon: Icon } = pages.find(({ name }) => name === page)!

  return (
    <section className="grid min-h-72 place-items-center rounded-card border border-line bg-card p-5 text-center">
      <div>
        <Icon className="mx-auto mb-4 text-accent" size={36} aria-hidden="true" />
        <h2 className="text-xl font-semibold">{page}</h2>
        <p className="mt-2 text-secondary">Coming soon. This page is a placeholder.</p>
      </div>
    </section>
  )
}
