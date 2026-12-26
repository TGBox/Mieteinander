export type Security = "WPA" | "WEP" | "nopass";

const escape = (text: string) => text.replace(/([\\;,":])/g, "\\$1");

/** The text phones understand when they scan a Wi-Fi QR code. */
export function wifiText(
  ssid: string,
  password: string,
  security: Security,
): string {
  const secret = security === "nopass" ? "" : `P:${escape(password)};`;
  return `WIFI:T:${security};S:${escape(ssid)};${secret};`;
}
