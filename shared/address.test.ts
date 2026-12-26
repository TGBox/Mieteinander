import { describe, expect, it } from "vitest";
import { formatAddress, splitAddress } from "./address";

describe("address", () => {
  const full = {
    street: "Musterstraße",
    house_number: "12a",
    address_extra: "2. Stock links",
    zip: "01234",
    city: "Musterstadt am See",
  };

  it("is written like on an envelope and leaves out what is missing", () => {
    expect(formatAddress(full)).toBe(
      "Musterstraße 12a\n2. Stock links\n01234 Musterstadt am See",
    );
    expect(
      formatAddress({ ...full, address_extra: "", house_number: "" }),
    ).toBe("Musterstraße\n01234 Musterstadt am See");
  });

  it("takes plain text apart", () => {
    expect(splitAddress(formatAddress(full))).toEqual(full);
    expect(
      splitAddress("Am Alten Markt 3-5, 01234 Musterstadt, Hinterhaus"),
    ).toEqual({
      street: "Am Alten Markt",
      house_number: "3-5",
      address_extra: "Hinterhaus",
      zip: "01234",
      city: "Musterstadt",
    });
  });

  it("loses nothing it does not understand", () => {
    expect(splitAddress("Irgendwo im Wald")).toMatchObject({
      street: "",
      address_extra: "Irgendwo im Wald",
    });
    expect(splitAddress("")).toMatchObject({ street: "", address_extra: "" });
  });
});
