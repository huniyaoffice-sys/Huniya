import PropertyForm from "../../../components/property-form";

export default function EditProperty({ property }) {
  return <PropertyForm key={property.id} property={property} />;
}
