import { formatRussianPhone, isValidRussianPhone } from "../../shared/phone.js";
import { METRIKA_ID } from "../analytics.js";

export const price = (house, assembly) =>
  assembly ? house.assembledPrice : house.kitPrice;
export const packageName = (assembly) =>
  assembly ? "Домокомплект со сборкой" : "Домокомплект";
export const money = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";

export function selection(catalog, search) {
  const params = new URLSearchParams(search);
  return {
    house: catalog.find((h) => h.id === params.get("project")) || catalog[0],
    assembly: params.get("kit") !== "materials",
  };
}

export function track(event, house, assembly) {
  // Analytics is optional. Its failure must not prompt a second submission.
  try {
    window.ym?.(METRIKA_ID, "reachGoal", event, {
      project: house.id,
      kit: assembly ? "assembly" : "materials",
      price: price(house, assembly),
    });
  } catch {
    /* blocked tracker */
  }
}

export function buildInquiry({
  layout,
  house,
  assembly,
  fields,
  preferences,
  search,
}) {
  if (!fields.consent) throw Error("Подтвердите согласие на обработку данных.");
  const name = fields.name.trim();
  if (!name) throw Error("Укажите ваше имя.");
  const digits = fields.phone.replace(/\D/g, "");
  if (
    !/^(?:7|8)?[3-9]\d{9}$/.test(digits) ||
    !isValidRussianPhone(fields.phone)
  )
    throw Error(
      "Укажите российский номер телефона с кодом города или оператора.",
    );
  if (layout.siteLayout?.projectId !== house.id)
    throw Error("План не совпал с проектом. Обновите страницу.");
  const params = new URLSearchParams(search);
  const campaign = {};
  for (const key of [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
  ]) {
    const value = params.get(key)?.trim();
    if (value && /^[\p{L}\p{N}_. -]{1,100}$/u.test(value))
      campaign[key] = value;
  }
  const offer = {
    projectId: house.id,
    name: house.name,
    package: packageName(assembly),
    assembled: assembly,
    price: price(house, assembly),
    quoteDate: house.quoteDate,
  };
  const notes = [
    "Соберите свой дом · " + house.name + " · " + house.area,
    offer.package +
      " от " +
      money(offer.price) +
      " по смете от " +
      house.quoteDate,
    house.included,
    preferences ? "Пожелания по 3D — " + preferences : "",
    fields.place.trim(),
    Object.entries(campaign)
      .map(([k, v]) => k + "=" + v)
      .join(" "),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    ...layout,
    createdAt: new Date().toISOString(),
    customer: { name, phone: formatRussianPhone(fields.phone), consent: true },
    source: "my-house",
    campaign,
    offer,
    notes,
  };
}
