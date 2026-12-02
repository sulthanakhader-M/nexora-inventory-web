import MasterDataPage from '../features/masterdata/MasterDataPage'

export default function SuppliersPage() {
  return <MasterDataPage title="Suppliers" subtitle="Vendors you buy stock from" noun="Supplier" table="suppliers" perm="suppliers" cacheKey="suppliers"
    searchKeys={['name', 'contact_person', 'phone', 'email', 'gstin']}
    fields={[
      { key: 'name', label: 'Supplier name', required: true }, { key: 'contact_person', label: 'Contact person' },
      { key: 'phone', label: 'Phone' }, { key: 'email', label: 'E-mail', type: 'email' },
      { key: 'gstin', label: 'GSTIN', type: 'gstin' }, { key: 'state', label: 'State', type: 'state' },
      { key: 'address', label: 'Address', type: 'textarea' },
    ]}
    columns={[
      { key: 'name', header: 'Name', sortValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-800">{r.name}</span> },
      { key: 'contact_person', header: 'Contact' }, { key: 'phone', header: 'Phone' }, { key: 'gstin', header: 'GSTIN' }, { key: 'state', header: 'State' },
    ]} />
}
