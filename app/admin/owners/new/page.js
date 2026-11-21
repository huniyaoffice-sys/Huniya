import AdminShell from "../../components/admin-shell";
import OwnerForm from "../../components/owner-form";

function NewOwnerPage() {
  return (
    <AdminShell title="Tambah Pemilik">
      <OwnerForm />
    </AdminShell>
  );
}

export default NewOwnerPage;
