"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, MoveDownRight, Play } from "lucide-react";
import { CityVisit } from "../experience/city-visit";
import { regions, type Region } from "@/lib/regions";
import type { Locale } from "@/lib/landing-copy";
import styles from "./landing.module.css";
import tour from "../experience/visit.module.css";
import { needsLightRendering, useSceneActive } from "./use-scene-active";

const GlobeScene = dynamic(
  () => import("./globe-scene").then(module => module.GlobeScene),
  { ssr: false },
);

const paris = regions.find(region => region.name === "Paris")!;

export function FlightPreview({locale, compact = false}: {locale: Locale; compact?: boolean}) {
  const [open,setOpen] = useState(false);
  return <>
    {compact ? <button type="button" className={styles.secondary} onClick={()=>setOpen(true)}>
      <span className={styles.clip}><Play size={14} fill="currentColor" aria-hidden="true" /></span>
      {locale === "fr" ? "Voir la vidéo" : "Watch the video"}
    </button> : <button type="button" className={tour.flight} onClick={()=>setOpen(true)}>
      <Play size={44} />
      <span><small>00:04 · {locale === "fr" ? "VIDÉO · VILLE RÉELLE" : "VIDEO · REAL CITY"}</small>{locale === "fr" ? "Survol nocturne" : "Night flight"}</span>
    </button>}
    {open && <CityVisit locale={locale} region={paris} film onExit={()=>setOpen(false)} />}
  </>;
}

export function GlobeHero({locale}: {locale: Locale}) {
  const [mode,setMode] = useState<"pending"|"full"|"light"|"reduced">("pending");
  const [target,setTarget] = useState(paris);
  const [diving,setDiving] = useState(false);
  const [open,setOpen] = useState(false);
  const globeRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const active = useSceneActive(globeRef);
  const en=locale==="en";

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 820px), (pointer: coarse)");
    const update = () => setMode(motion.matches ? "reduced" : compact.matches || needsLightRendering() ? "light" : "full");
    update();
    motion.addEventListener("change", update);
    compact.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      compact.removeEventListener("change", update);
    };
  }, []);

  useEffect(()=>{
    if(!diving) return;
    const timer=window.setTimeout(()=>{setOpen(true);setDiving(false);},mode==="reduced"?0:720);
    return ()=>window.clearTimeout(timer);
  },[diving,mode]);

  function enter(place:Region) {
    if(diving) return;
    setTarget(place);
    setDiving(true);
  }
  function change(direction:number) {
    if(!diving) setTarget(regions[(regions.indexOf(target)+direction+regions.length)%regions.length]);
  }

  return (
    <div ref={globeRef} className={styles.globe}>
      <div className={styles.world} aria-hidden="true"
        onPointerDown={event=>{swipe.current=event.clientX;}}
        onPointerCancel={()=>{swipe.current=null;}}
        onPointerUp={event=>{
          if(swipe.current!==null && Math.abs(event.clientX-swipe.current)>32) change(event.clientX<swipe.current?1:-1);
          swipe.current=null;
        }}>
        {mode!=="pending" && <GlobeScene active={active} light={mode!=="full"} reduced={mode==="reduced"}
          target={target} diving={diving} locale={locale} onEnter={enter} />}
      </div>
      {!diving && <span className={styles.pin} aria-hidden="true">{target.city[locale]}</span>}
      <div className={styles.region}>
        <button onClick={()=>change(-1)} aria-label={en?"Previous city":"Ville précédente"}><ChevronLeft /></button>
        <select aria-label={en?"Choose a city":"Choisir une ville"} disabled={diving} value={target.name}
          onChange={e=>setTarget(regions.find(r=>r.name===e.target.value)!)}>
          {regions.map(r=><option key={r.name} value={r.name}>{r.city[locale]}</option>)}
        </select>
        <button onClick={()=>change(1)} aria-label={en?"Next city":"Ville suivante"}><ChevronRight /></button>
        <button className={styles.dive} onClick={()=>enter(target)}>{en?"Enter":"Entrer"} <MoveDownRight size={15}/></button>
      </div>
      {open && <CityVisit locale={locale} region={target} onExit={()=>setOpen(false)}/>}
    </div>
  );
}
