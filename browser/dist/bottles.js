import * as original from './bottle.js?v=115';
import {labFlask} from './lab-flask.js?v=115';
import {separatingFunnel,conicalFlask} from './lab-vessels.js?v=115';
import {waterBottle} from './water.js?v=115';
import {catPawCup} from './cat-paw-cup.js?v=115';
const classic=Object.freeze({id:'classic',name:'Original bottle',...original});
export const BOTTLES=Object.freeze({classic,
  'classic-water':waterBottle(classic,'classic-water','Original bottle · water'),
  'separating-funnel':separatingFunnel,'conical-flask':conicalFlask,
  'separating-funnel-water':waterBottle(separatingFunnel,'separating-funnel-water','Separating funnel · water'),
  'conical-flask-water':waterBottle(conicalFlask,'conical-flask-water','Conical flask · water'),
  'lab-flask':labFlask,
  'lab-flask-water':waterBottle(labFlask,'lab-flask-water','Three-neck flask · water'),
  'cat-paw-cup':catPawCup});
export const bottleFor=id=>Object.hasOwn(BOTTLES,id)?BOTTLES[id]:BOTTLES.classic;
export const isBottleId=id=>Object.hasOwn(BOTTLES,id);
