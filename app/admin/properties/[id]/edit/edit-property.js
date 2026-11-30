import PropertyForm from "../../../components/property-form";

export default function EditProperty({ property, facilities }) {
  return (
    <PropertyForm
      facilities={facilities}
      key={property.id}
      property={property}
    />
  );
}
