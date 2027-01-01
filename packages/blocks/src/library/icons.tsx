import {
  ArrowRight, Award, BadgeCheck, Calendar, CalendarCheck, Check, CircleCheck, Clock, CreditCard, Download, Droplets, Factory, Fan,
  Flame, Gauge, Gift, Globe, Heart, HeartHandshake, House, Leaf, Lightbulb, Lock, Mail, MapPin, MessageCircle,
  Package, Phone, Plug, Quote, Recycle, Rocket, Ruler, Scissors, Settings, Shield, ShieldCheck, ShoppingBag,
  ShoppingCart, Smile, Snowflake, Sparkles, Star, Sun, Moon, Thermometer, ThumbsUp, Timer, Truck, User, Users, Wind,
  Wrench, Zap, Plus, Minus, X, Navigation, ChevronDown, ChevronLeft, ChevronRight, ArrowUpRight, ArrowUp, ArrowLeft, Copy, Share2, Instagram, Facebook, Linkedin,
  Youtube, Search, Menu, Bike, BatteryCharging, Flower2, Dumbbell, Sparkle, Building2, Hammer,
  Beef, ChefHat, Croissant, FileText, Camera, Calculator, Dot, Refrigerator, Utensils, Scale, CookingPot, Store, Microwave,
  Play, Pause, Volume2, VolumeX, Info, TriangleAlert,
  type LucideIcon, type LucideProps,
} from "lucide-react";
import type { ComponentType, CSSProperties } from "react";
import { brandIcons, lineIcons } from "./icons-line";

/**
 * Curated icon set (named imports keep bundles small). Stored in documents by
 * kebab-case name so the set can grow without migrations.
 */
export const iconSet: Record<string, LucideIcon | ComponentType<LucideProps>> = {
  "arrow-right": ArrowRight, award: Award, "badge-check": BadgeCheck, calendar: Calendar, "calendar-check": CalendarCheck, check: Check,
  "circle-check": CircleCheck, clock: Clock, "credit-card": CreditCard, download: Download, droplets: Droplets,
  factory: Factory, fan: Fan, flame: Flame, gauge: Gauge, gift: Gift, globe: Globe, heart: Heart,
  "heart-handshake": HeartHandshake, house: House, leaf: Leaf, lightbulb: Lightbulb, lock: Lock, mail: Mail,
  "map-pin": MapPin, "message-circle": MessageCircle, package: Package, phone: Phone, plug: Plug, quote: Quote,
  recycle: Recycle, rocket: Rocket, ruler: Ruler, scissors: Scissors, settings: Settings, shield: Shield,
  "shield-check": ShieldCheck, "shopping-bag": ShoppingBag, "shopping-cart": ShoppingCart, smile: Smile,
  snowflake: Snowflake, sparkles: Sparkles, star: Star, sun: Sun, moon: Moon, thermometer: Thermometer, "thumbs-up": ThumbsUp,
  timer: Timer, truck: Truck, user: User, users: Users, wind: Wind, wrench: Wrench, zap: Zap,
  plus: Plus, minus: Minus, x: X, navigation: Navigation, "chevron-down": ChevronDown, "chevron-left": ChevronLeft, "chevron-right": ChevronRight,
  info: Info, "triangle-alert": TriangleAlert,
  "arrow-up-right": ArrowUpRight, instagram: Instagram, facebook: Facebook, linkedin: Linkedin, youtube: Youtube,
  bike: Bike, "battery-charging": BatteryCharging, flower: Flower2, dumbbell: Dumbbell, sparkle: Sparkle,
  building: Building2, hammer: Hammer, search: Search, menu: Menu,
  beef: Beef, "chef-hat": ChefHat, croissant: Croissant, "file-text": FileText, camera: Camera, calculator: Calculator,
  play: Play, pause: Pause, volume: Volume2, "volume-off": VolumeX,
  dot: Dot, refrigerator: Refrigerator, utensils: Utensils, scale: Scale, "cooking-pot": CookingPot, store: Store, microwave: Microwave,
  "arrow-up": ArrowUp, "arrow-left": ArrowLeft, copy: Copy, "share-2": Share2,
  ...lineIcons,
  ...brandIcons,
};

export const iconNames = Object.keys(iconSet);

/** Prefix for the theme's own icons (`theme.brand.glyphs`), drawn from CSS variables. */
export const GLYPH_PREFIX = "glyph:";

export function IconGlyph({ name, ...props }: { name: string } & LucideProps) {
  if (name.startsWith(GLYPH_PREFIX)) {
    const id = name.slice(GLYPH_PREFIX.length).replace(/[^a-z0-9-]/g, "");
    const size = props.size ?? 24;
    return (
      <span
        aria-hidden="true"
        className={props.className ? `qb-glyph ${props.className}` : "qb-glyph"}
        style={{ "--qb-glyph": `var(--qb-glyph-${id})`, "--qb-glyph-size": typeof size === "number" ? `${size}px` : size, ...props.style } as CSSProperties}
      />
    );
  }
  const Glyph = iconSet[name];
  if (!Glyph) return null;
  return <Glyph aria-hidden="true" {...props} />;
}
