import React, { useState, useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import { submitPublicIntake } from "../../shared/team-api.js";
import { buildInquiry, money, packageName, price, track } from "./selection.js";

export default function Request({ house, assembly, preferences, close, busy }) {
  const [status, setStatus] = useState({});
  const lock = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    lock.current = true;
    busy.current = true;
    setStatus({ sending: true });
    try {
      const response = await fetch(house.layout);
      if (!response.ok)
        throw Error("Не удалось загрузить планировку. Попробуйте ещё раз.");
      const layout = await response.json();
      const request = buildInquiry({
        layout,
        house,
        assembly,
        fields,
        preferences,
        search: location.search,
      });
      const result = await submitPublicIntake(request);
      if (!result?.ok || !result.number)
        throw Error("Сервер не подтвердил получение заявки.");
      setStatus({ number: result.number });
      track("lead_submit", house, assembly);
    } catch (error) {
      lock.current = false;
      setStatus({ error: error.message });
    } finally {
      busy.current = false;
    }
  }
  if (status.number)
    return (
      <>
        <h2>Заявка принята</h2>
        <p>
          Ваш номер — {status.number}. Менеджер ЭФТ свяжется с вами по
          указанному телефону и уточнит смету на дом «{house.name}».
        </p>
        <button className="cta" onClick={close}>
          Вернуться к проекту
        </button>
      </>
    );
  return (
    <>
      <h2>Запросить смету</h2>
      <p>
        «{house.name}» · {house.area} · {packageName(assembly).toLowerCase()}
      </p>
      <div className="details">
        По смете от {house.quoteDate}
        <b>от {money(price(house, assembly))}</b>
      </div>
      <form className="form" onSubmit={submit}>
        <label>
          Ваше имя
          <input
            name="name"
            autoComplete="given-name"
            required
            maxLength={70}
          />
        </label>
        <label>
          Телефон для связи
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+7 (___) ___-__-__"
            required
            maxLength={20}
          />
        </label>
        <label>
          Где планируете строить?
          <textarea
            name="place"
            rows={2}
            placeholder="Например, Наро-Фоминск"
            maxLength={400}
          />
        </label>
        {preferences && <p className="note">{preferences}</p>}
        <label className="consent">
          <input type="checkbox" name="consent" required />
          Согласен на обработку моих данных для связи по заявке и передачу
          выбранной планировки специалисту ЭФТ.
        </label>
        {status.error && <p role="alert">{status.error}</p>}
        <button className="cta" disabled={status.sending}>
          {status.sending ? "Отправляем…" : "Отправить заявку"} <ArrowUpRight />
        </button>
      </form>
    </>
  );
}
