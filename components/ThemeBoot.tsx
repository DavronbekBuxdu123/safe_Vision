"use client";
import {useEffect} from "react";
export default function ThemeBoot(){useEffect(()=>{const media=window.matchMedia('(prefers-color-scheme: dark)');const apply=()=>{const saved=localStorage.getItem('safevision-theme');const dark=saved==='dark'||(!saved)||(saved==='system'&&media.matches);document.documentElement.classList.toggle('dark',dark);document.documentElement.dataset.theme=dark?'dark':'light'};apply();media.addEventListener('change',apply);return()=>media.removeEventListener('change',apply)},[]);return null}
