import ClientForm from '../client-form'

export default function NewClientPage() {
  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Nouveau client</h1>
      <ClientForm />
    </div>
  )
}
