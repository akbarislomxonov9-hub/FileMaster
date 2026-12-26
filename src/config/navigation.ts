import heroGlassImg from '../assets/images/filemaster_hero_glass_1798265200875.jpg';
import aboutStudioImg from '../assets/images/filemaster_about_studio_1798265202858.jpg';
import type { RouteId } from '../types';

export interface NavItem {
  id: RouteId;
  labelKey: string;
  scrollSection?: string;
}

export const HEADER_NAV_ITEMS: NavItem[] = [
  { id: 'home', labelKey: 'nav.home' },
  { id: 'tools', labelKey: 'nav.tools' },
  { id: 'home', labelKey: 'nav.features', scrollSection: 'features' },
  { id: 'pricing', labelKey: 'nav.pricing' },
  { id: 'about', labelKey: 'nav.about' },
];

export const SIDEBAR_NAV_ITEMS: Array<{ id: RouteId; labelKey: string; iconName: string }> = [
  { id: 'dashboard', labelKey: 'sidebar.overview', iconName: 'LayoutDashboard' },
  { id: 'tools', labelKey: 'sidebar.allTools', iconName: 'Grid3X3' },
  { id: 'my-files', labelKey: 'sidebar.myFiles', iconName: 'FolderOpen' },
  { id: 'recent-activity', labelKey: 'sidebar.recentActivity', iconName: 'Activity' },
  { id: 'favorites', labelKey: 'sidebar.favorites', iconName: 'Star' },
  { id: 'history', labelKey: 'sidebar.history', iconName: 'Clock' },
  { id: 'settings', labelKey: 'sidebar.settings', iconName: 'Settings' },
  { id: 'help', labelKey: 'sidebar.helpCenter', iconName: 'HelpCircle' },
];

export const HERO_MEDIA = {
  heroGlass: heroGlassImg,
  aboutStudio: aboutStudioImg,
};
