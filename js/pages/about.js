/**
 * Wovenly — About page controller (about.html).
 * Triggers GSAP ScrollTrigger stat count-up and section choreography.
 */

import { countUp, revealOnScroll } from '../animations.js';

countUp('[data-js="stat-number"]');
revealOnScroll();
