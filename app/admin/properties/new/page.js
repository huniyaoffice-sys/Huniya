import AdminShell from "../../components/admin-shell";
import PropertyForm from "../../components/property-form";

function AddPropertyPage() {
  return (
    <AdminShell title="Tambah Properti">
      <PropertyForm />
    </AdminShell>
  );
}

export default AddPropertyPage;
