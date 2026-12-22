import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowDown,
  Check,
  Maximize,
  House,
  Box,
  PanelsTopLeft,
  X,
} from "lucide-react";
import forest from "../../react/export/showcase/landscapes/forest-summer.webp";
import { money, price, selection, packageName, track } from "./selection.js";
import Request from "./Request.jsx";
import Tour from "./Tour.jsx";
import ChannelLinks from "../ChannelLinks.jsx";

const asset = (name) => "./site-assets/" + name;
const views = ["Фасад", "Планировка", "3D"];
const icons = [House, PanelsTopLeft, Box];

function Cards({ catalog, selected, onPick }) {
  return (
    <div className="projects" role="group" aria-label="Проект">
      {catalog.map((h) => (
        <button
          key={h.id}
          className="card"
          aria-pressed={selected.id === h.id}
          onClick={() => onPick(h)}
        >
          <b>
            <img alt="" src={asset(h.image)} />
            <span className="check">
              <Check />
            </span>
          </b>
          <strong>{h.name}</strong>
          <small>{h.area}</small>
        </button>
      ))}
    </div>
  );
}

function Prices({ house }) {
  return (
    <>
      <div className="details">
        Домокомплект<b>от {money(house.kitPrice)}</b>
      </div>
      <div className="details">
        Со сборкой<b>от {money(house.assembledPrice)}</b>
      </div>
      <p className="note">
        Расчёт ЭФТ от {house.quoteDate}. В первом варианте учтены материалы, во
        втором — также работы по смете. Отделка на изображении условная.
      </p>
    </>
  );
}

export default function Landing({ catalog }) {
  const [house, setHouse] = useState(catalog[0]);
  const [pending, setPending] = useState(house);
  const [assembly, setAssembly] = useState(true);
  const [panel, setPanel] = useState(null);
  const [view, setView] = useState(0);
  const modal = useRef(null),
    busy = useRef(false),
    preferences = useRef({});
  useEffect(() => {
    function read() {
      const initial = selection(catalog, location.search);
      setHouse(initial.house);
      setAssembly(initial.assembly);
    }
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [catalog]);
  useEffect(() => {
    const dialog = modal.current;
    if (panel) {
      dialog.showModal();
      dialog.scrollTop = 0;
    } else dialog.close();
  }, [panel]);
  function close() {
    if (!busy.current) setPanel(null);
  }
  function open(key) {
    if (key === "pick") setPending(house);
    if (key === "request") track("house_request", house, assembly);
    setPanel(key);
  }
  function choose(h, assembled, event) {
    setHouse(h);
    setAssembly(assembled);
    const url = new URL(location.href);
    url.searchParams.set("project", h.id);
    url.searchParams.set("kit", assembled ? "assembly" : "materials");
    history.replaceState(null, "", url);
    track(event, h, assembled);
  }
  function look(index) {
    setView(index);
    open("media");
    if (index === 1) track("house_plan", house, assembly);
  }
  const total = money(price(house, assembly));
  const order = (
    <button className="cta" onClick={() => open("request")}>
      Получить смету <ArrowUpRight />
    </button>
  );
  return (
    <>
      <main>
        <section className="hero">
          <div className="scene">
            <img className="trees" src={forest} alt="" />
            <img
              key={house.id}
              className="front"
              src={asset(house.image)}
              alt={"Фасад дома «" + house.name + "»"}
            />
          </div>
          <header>
            <a href="./" aria-label="ЭФТ — на главную">
              <img id="logo" src={asset("eft-logo-dark.png")} alt="ЭФТ" />
            </a>
            <nav>
              <button onClick={() => open("pick")}>Проекты</button>
              <button onClick={() => open("scope")}>Комплектация</button>
              <button onClick={() => open("steps")}>Как строим</button>
            </nav>
            <a
              className="phone"
              href="tel:+74957459911"
              onClick={() => track("house_phone", house, assembly)}
            >
              +7 (495) 745-99-11{" "}
              <span className="round">
                <ArrowUpRight />
              </span>
            </a>
          </header>
          <div className="copy">
            <h1>
              Соберите
              <br />
              свой <em>дом</em>
            </h1>
            <p>
              Выберите проект и комплектацию,
              <br />
              чтобы узнать стоимость строительства.
            </p>
            <button className="cta" onClick={() => open("pick")}>
              Выбрать проект <ArrowDown />
            </button>
          </div>
          <div className="views">
            <div className="modes">
              {views.map((v, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={v}
                    className={i === 0 ? "selected" : ""}
                    onClick={() => look(i)}
                  >
                    <Icon />
                    {v}
                  </button>
                );
              })}
            </div>
            <button
              className="round"
              onClick={() => look(0)}
              aria-label="На весь экран"
            >
              <Maximize />
            </button>
          </div>
        </section>
        <div className="tray" id="selection">
          <section>
            <h2>
              <i>01</i> Проект
            </h2>
            <Cards
              catalog={catalog}
              selected={house}
              onPick={(h) => choose(h, assembly, "house_project")}
            />
          </section>
          <section>
            <h2>
              <i>02</i> Комплектация
            </h2>
            <div className="options" role="group" aria-label="Комплектация">
              {[false, true].map((value) => (
                <button
                  className="option"
                  key={String(value)}
                  aria-pressed={assembly === value}
                  onClick={() => choose(house, value, "house_package")}
                >
                  {value ? "Со сборкой" : "Домокомплект"}
                </button>
              ))}
            </div>
            <button className="under" onClick={() => open("scope")}>
              Что входит?
            </button>
          </section>
          <section className="sum">
            <h2>Стоимость от</h2>
            <div id="cost" aria-live="polite">
              {total}
            </div>
            {order}
          </section>
        </div>
      </main>
      <footer className="landing-channels"><ChannelLinks compact /></footer>
      <dialog
        ref={modal}
        className={panel === "media" ? "media" : ""}
        aria-label="Проект дома"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target !== modal.current) return;
          const r = e.target.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }}
      >
        <button aria-label="Закрыть" className="close round" onClick={close}>
          <X />
        </button>
        <div id="content">
          {panel === "pick" && (
            <div className="wide">
              <h2>Выберите проект</h2>
              <Cards catalog={catalog} selected={pending} onPick={setPending} />
              <p>
                {pending.name} · {pending.dimensions} · {pending.tag}
              </p>
              <p>{pending.description}</p>
              <Prices house={pending} />
              <button
                className="cta"
                onClick={() => {
                  choose(pending, assembly, "house_project");
                  close();
                  document
                    .getElementById("selection")
                    .scrollIntoView({ block: "end" });
                }}
              >
                Выбрать «{pending.name}» <ArrowUpRight />
              </button>
            </div>
          )}
          {panel === "scope" && (
            <>
              <h2>
                {house.name} · {house.area}
              </h2>
              <p>{house.description}</p>
              <h3>В составе проекта</h3>
              <p>{house.included}</p>
              <Prices house={house} />
              {order}
            </>
          )}
          {panel === "steps" && (
            <>
              <h2>Как строим</h2>
              <h3>01　Проект и участок</h3>
              <p>
                Обсуждаем планировку, подъезд к участку, основание и пожелания
                по отделке.
              </p>
              <h3>02　Смета и договор</h3>
              <p>Согласуем состав домокомплекта, стоимость работ и сроки.</p>
              <h3>03　Изготовление и доставка</h3>
              <p>
                Готовим комплект по проекту и договариваемся о доставке на
                участок.
              </p>
              <h3>04　Сборка</h3>
              <p>
                Если вы выбрали монтаж, бригада собирает дом в согласованной
                комплектации.
              </p>
              <button className="cta" onClick={() => open("pick")}>
                Посмотреть проекты <ArrowUpRight />
              </button>
            </>
          )}
          {panel === "request" && (
            <Request
              house={house}
              assembly={assembly}
              preferences={preferences.current[house.id]}
              close={close}
              busy={busy}
            />
          )}
          {panel === "media" && (
            <>
              <div className="mediaTop">
                <strong>
                  {house.name} · {house.area}
                </strong>
                {views.map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={i === view}
                    onClick={() => look(i)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {view === 2 ? (
                <Tour
                  house={house}
                  preferences={preferences}
                  onReady={() => track("house_3d", house, assembly)}
                />
              ) : (
                <img
                  className={view === 1 ? "plan" : ""}
                  alt={views[view] + " " + house.name}
                  src={asset(view ? house.interior : house.image)}
                />
              )}
              <div className="caption">
                {view === 2
                  ? "Эскиз по планировке. Отделка и окружение показаны для примера и не меняют цену."
                  : [
                      house.dimensions,
                      house.tag,
                      packageName(assembly) + " от " + total,
                    ].join(" · ")}
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
