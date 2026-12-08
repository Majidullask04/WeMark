import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
  type CountryCode,
} from "libphonenumber-js";

export interface CountryOption {
  iso: CountryCode;
  name: string;
  dialCode: string; // e.g., "+91"
  callingCode: string; // e.g., "91"
  searchText: string;
}

export interface WaLinkResult {
  isEmpty: boolean;
  isValid: boolean;
  country: CountryCode;
  callingCode: string;
  sanitizedNational: string;
  e164: string | null; // e.g., "+919876543210"
  digitsOnly: string | null; // e.g., "919876543210"
  formattedInternational: string | null;
  formattedNational: string | null;
  waUrl: string | null;
  errorMessage: string | null;
}

export interface MessageTemplate {
  id: string;
  label: string;
  text: string;
}

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "order-inquiry",
    label: "Order Inquiry",
    text: "Hello, I would like to place an order and check item availability.",
  },
  {
    id: "book-appointment",
    label: "Book Appointment",
    text: "Hello, I would like to book an appointment. Please share available slots.",
  },
  {
    id: "customer-support",
    label: "Customer Support",
    text: "Hello, I need assistance with a recent order or service request.",
  },
  {
    id: "quick-hello",
    label: "Quick Hello",
    text: "Hello, I found your contact via QR code and wanted to connect.",
  },
];

let cachedCountries: CountryOption[] | null = null;

/**
 * Returns all supported countries from libphonenumber-js with English display names
 * and dial codes, placing India (+91) first followed by alphabetical order.
 */
export function getCountryOptions(): CountryOption[] {
  if (cachedCountries) return cachedCountries;

  const displayNames =
    typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames(["en"], { type: "region" })
      : null;

  const options: CountryOption[] = getCountries().map((iso) => {
    const callingCode = getCountryCallingCode(iso);
    const dialCode = `+${callingCode}`;
    let name: string = iso;
    try {
      name = displayNames?.of(iso) || iso;
    } catch {
      name = iso;
    }
    return {
      iso,
      name,
      dialCode,
      callingCode,
      searchText: `${name.toLowerCase()} ${iso.toLowerCase()} ${dialCode} ${callingCode}`,
    };
  });

  options.sort((a, b) => {
    if (a.iso === "IN") return -1;
    if (b.iso === "IN") return 1;
    return a.name.localeCompare(b.name);
  });

  cachedCountries = options;
  return options;
}

/**
 * Sanitizes raw phone input by removing spaces, parentheses, hyphens, dots,
 * and leading trunk zeros. If the user pastes an international '+' prefix,
 * strips '+' when parsing with the selected country context or lets caller handle it.
 */
export function sanitizePhoneInput(raw: string): string {
  const digitsOnly = raw.replace(/[\s().\-+]/g, "").replace(/[^\d]/g, "");
  return digitsOnly.replace(/^0+/, "");
}

/**
 * Parses and validates a phone number against the chosen country code and builds
 * a canonical https://wa.me/<digits>?text=<encoded> link.
 */
export function buildWaLink(params: {
  country: CountryCode;
  rawPhone: string;
  message: string;
}): WaLinkResult {
  const { country, rawPhone, message } = params;
  const callingCode = getCountryCallingCode(country);
  const trimmedRaw = rawPhone.trim();

  if (!trimmedRaw) {
    return {
      isEmpty: true,
      isValid: false,
      country,
      callingCode,
      sanitizedNational: "",
      e164: null,
      digitsOnly: null,
      formattedInternational: null,
      formattedNational: null,
      waUrl: null,
      errorMessage: null,
    };
  }

  // If user explicitly pasted a leading '+', parse directly as international first.
  const hasPlus = trimmedRaw.startsWith("+");
  const sanitized = sanitizePhoneInput(trimmedRaw);

  if (!sanitized) {
    return {
      isEmpty: false,
      isValid: false,
      country,
      callingCode,
      sanitizedNational: "",
      e164: null,
      digitsOnly: null,
      formattedInternational: null,
      formattedNational: null,
      waUrl: null,
      errorMessage: "Enter digits only for the phone number.",
    };
  }

  const candidate = hasPlus ? `+${sanitized}` : sanitized;
  const parsed = parsePhoneNumberFromString(candidate, hasPlus ? undefined : country);
  const lengthStatus = validatePhoneNumberLength(candidate, hasPlus ? undefined : country);

  if (!parsed || !parsed.isValid()) {
    let errorMessage = `Enter a valid phone number for +${callingCode}.`;
    if (lengthStatus === "TOO_SHORT") {
      errorMessage = `Number is too short for +${callingCode}.`;
    } else if (lengthStatus === "TOO_LONG") {
      errorMessage = `Number is too long for +${callingCode}.`;
    } else if (lengthStatus === "INVALID_COUNTRY") {
      errorMessage = "Country dial code is not recognized.";
    } else if (lengthStatus === "INVALID_LENGTH") {
      errorMessage = `Invalid digit length for +${callingCode}.`;
    }

    return {
      isEmpty: false,
      isValid: false,
      country,
      callingCode,
      sanitizedNational: sanitized,
      e164: null,
      digitsOnly: null,
      formattedInternational: null,
      formattedNational: null,
      waUrl: null,
      errorMessage,
    };
  }

  const e164 = parsed.number; // e.g. "+919876543210"
  const digitsOnly = e164.replace(/^\+/, "");
  const cleanMessage = message.trim();
  const waUrl = cleanMessage
    ? `https://wa.me/${digitsOnly}?text=${encodeURIComponent(cleanMessage)}`
    : `https://wa.me/${digitsOnly}`;

  return {
    isEmpty: false,
    isValid: true,
    country: parsed.country || country,
    callingCode: parsed.countryCallingCode,
    sanitizedNational: parsed.nationalNumber,
    e164,
    digitsOnly,
    formattedInternational: parsed.formatInternational(),
    formattedNational: parsed.formatNational(),
    waUrl,
    errorMessage: null,
  };
}
