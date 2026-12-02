import MasterDataPage from '../features/masterdata/MasterDataPage'

export default function CustomersPage() {
  return <MasterDataPage title="Customers" subtitle="Buyers you invoice. The state decides CGST/SGST or IGST." noun="Customer" table="customers" perm="customers" cacheKey="customers"
    searchKeys={['name', 'phone', 'email', 'gstin']}
    fields={[
      { key: 'name', label: 'Customer name', required: true }, { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'E-mail', type: 'email' }, { key: 'gstin', label: 'GSTIN', type: 'gstin' },
      { key: 'state', label: 'State', type: 'state', withCode: true }, { key: 'address', label: 'Address', type: 'textarea' },
    ]}
    columns={[
      { key: 'name', header: 'Name', sortValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-800">{r.name}</span> },
      { key: 'phone', header: 'Phone' }, { key: 'gstin', header: 'GSTIN' }, { key: 'state', header: 'State' },
    ]} />
}
