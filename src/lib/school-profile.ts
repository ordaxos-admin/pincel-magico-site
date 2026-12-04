/**
 * Fonte única (SSOT) da identidade institucional do Centro Educacional
 * Pincel Mágico. Site, portais, metadados e dados estruturados leem daqui;
 * nenhum outro arquivo deve repetir nome, telefone ou endereço.
 */
export const SCHOOL_PROFILE = Object.freeze({
  slug: "pincelmagico",
  name: "Centro Educacional Pincel Mágico",
  shortName: "Pincel Mágico",
  tagline: "Aprender hoje. Construir o amanhã.",
  description:
    "Educação Infantil a partir do G2 e Ensino Fundamental do 1º ao 9º ano, em Chapada do Rio Vermelho, Salvador, Bahia.",
  phone: Object.freeze({ display: "(71) 3240-6239", href: "tel:+557132406239", international: "+55-71-3240-6239" }),
  address: Object.freeze({
    street: "Rua Antonino Casaes, 270",
    postalCode: "41927-225",
    district: "Chapada do Rio Vermelho",
    city: "Salvador",
    state: "BA",
    country: "BR",
  }),
  map: Object.freeze({
    provider: "Google Maps",
    placeId: "ChIJz6h3QFYbFgcRkMXnCQg4P-0",
    googleMapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Centro+Educacional+Pincel+Magico%2C+Rua+Antonino+Casaes%2C+270%2C+Salvador%2C+BA&query_place_id=ChIJz6h3QFYbFgcRkMXnCQg4P-0",
    embedUrl: "https://www.google.com/maps?q=place_id%3AChIJz6h3QFYbFgcRkMXnCQg4P-0&output=embed",
    wazeUrl:
      "https://www.waze.com/live-map/directions/br/ba/centro-educacional-pincel-magico?to=place.ChIJz6h3QFYbFgcRkMXnCQg4P-0",
  }),
  instagram: Object.freeze({ handle: "@_magicopincel", url: "https://www.instagram.com/_magicopincel/" }),
  logo: Object.freeze({ src: "/assets/logo-pincel-magico.webp", width: 240, height: 94 }),
  censusSource: Object.freeze({
    label: "Escola em Dados",
    url: "https://escolaemdados.com.br/ba/salvador/centro-educacional-pincel-magico-29785626",
  }),
});

export const SCHOOL_ADDRESS_LINE =
  `${SCHOOL_PROFILE.address.street} · ${SCHOOL_PROFILE.address.district} · ${SCHOOL_PROFILE.address.city} - ${SCHOOL_PROFILE.address.state}`;

export const SCHOOL_MAPS_URL = SCHOOL_PROFILE.map.googleMapsUrl;
export const SCHOOL_MAPS_EMBED_URL = SCHOOL_PROFILE.map.embedUrl;
export const SCHOOL_WAZE_URL = SCHOOL_PROFILE.map.wazeUrl;
