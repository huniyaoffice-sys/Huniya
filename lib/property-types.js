export const PROPERTY_TYPES = ["Male", "Female", "Mixed", "Texas"];

export const PROPERTY_TYPE_LABELS = {
  Male: "Khusus pria",
  Female: "Khusus wanita",
  Mixed: "Campuran",
  Texas: "Texas",
};

export function getPropertyTypeLabel(value, fallback = value) {
  return PROPERTY_TYPE_LABELS[value] || fallback;
}
