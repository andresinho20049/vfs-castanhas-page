export const VFS_BRAND = {
  name: "VFS Castanhas",
  tagline: "Castanhas selecionadas, doces tradicionais e comunidade frente ao mar",
  phoneDisplay: "(13) 99790-7864",
  phoneE164: "5513997907864",
  whatsappUrl:
    "https://wa.me/5513997907864?text=Ol%C3%A1%2C%20vim%20pelo%20portal%20da%20VFS%20Castanhas%20e%20gostaria%20de%20um%20atendimento%20espec%C3%ADfico.",
  location: {
    street: "R. José Plácido de Medeiros, 27",
    neighborhood: "Jardim Jamaica",
    cityState: "Itanhaém - SP",
    zipCode: "11754-040",
    fullAddress:
      "R. José Plácido de Medeiros, 27 - Jardim Jamaica, Itanhaém - SP, CEP 11754-040",
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=R.+Jos%C3%A9+Pl%C3%A1cido+de+Medeiros%2C+27+-+Jardim+Jamaica%2C+Itanha%C3%A9m+-+SP%2C+11754-040",
    highlight: "Frente para o mar, ao lado de uma adega parceira com sinuca",
    hours: [
      { days: "Segunda a Sexta", time: "9h às 17h" },
      { days: "Sábado", time: "9h às 13h" },
      { days: "Domingo", time: "Fechado" },
    ],
  },
} as const;

export type CommercialFront = "b2c" | "b2b";
export type ProductFrontScope = CommercialFront | "both";
export type UserRole =
  | "visitor"
  | "customer_b2c"
  | "customer_b2b"
  | "staff_ops"
  | "admin";
