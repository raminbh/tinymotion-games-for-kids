// The installed games, in start-screen order.
// To add a game: create games/<id>/game.js (see games/README.md) and import it here.

import toyHunt from './toy-hunt/game.js';
import trafficLight from './traffic-light/game.js';
import crossStreet from './cross-street/game.js';
import hungryCar from './hungry-car/game.js';
import hungryTruck from './hungry-truck/game.js';
import biteDrive from './bite-drive/game.js';
import goal from './goal/game.js';
import driveCar from './drive-car/game.js';
import roadTrip from './road-trip/game.js';

export const GAMES = [trafficLight, crossStreet, hungryCar, hungryTruck, driveCar, roadTrip, goal, biteDrive, toyHunt];
