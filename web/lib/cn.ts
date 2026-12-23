import { twMerge, type ClassNameValue } from "tailwind-merge";

/** 클래스를 합친다. bg-ink와 bg-red-500처럼 겹치는 클래스는 뒤에 온 것만 남긴다. */
export const cn = (...classes: ClassNameValue[]) => twMerge(classes);
