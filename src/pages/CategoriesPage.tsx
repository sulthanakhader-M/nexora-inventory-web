import MasterDataPage from '../features/masterdata/MasterDataPage'

export default function CategoriesPage() {
  return <MasterDataPage title="Categories" subtitle="Group your products the way your business does" noun="Category" table="product_categories"
    perm="product_categories" cacheKey="categories" searchKeys={['name']}
    fields={[{ key: 'name', label: 'Category name', required: true }]}
    columns={[{ key: 'name', header: 'Name', sortValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-800">{r.name}</span> }]} />
}
