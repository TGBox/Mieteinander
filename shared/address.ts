export type Address = {
  street: string;
  house_number: string;
  /** Floor, name on the bell, rear building */
  address_extra: string;
  zip: string;
  city: string;
};

const EMPTY: Address = {
  street: "",
  house_number: "",
  address_extra: "",
  zip: "",
  city: "",
};
export const ADDRESS_FIELDS = Object.keys(EMPTY) as (keyof Address)[];

const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

/** The way it is written on an envelope */
export const formatAddress = (a: Address): string =>
  [join(a.street, a.house_number), a.address_extra, join(a.zip, a.city)]
    .filter(Boolean)
    .join("\n");

/** Suggests the parts of an address that was typed as plain text. What it does not understand ends up in "address_extra". */
export function splitAddress(text: string): Address {
  const result = { ...EMPTY };
  const rest: string[] = [];
  const parts = text
    .split(/[\n,]/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const place = /^(?:D-)?(\d{5})\s+(.+)$/.exec(part);
    const street =
      /^(\D{2,}?)\s+(\d+\s?[a-z]?(?:\s?[-/]\s?\d+\s?[a-z]?)?)$/i.exec(part);
    if (place && !result.zip) {
      result.zip = place[1]!;
      result.city = place[2]!;
    } else if (street && !result.street) {
      result.street = street[1]!;
      result.house_number = street[2]!;
    } else rest.push(part);
  }
  result.address_extra = rest.join(", ");
  return result;
}
