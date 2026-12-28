---
title: Animations and sockets
label: Animations and sockets
description: How the animations, moving parts, ammo count and sockets of the rilaq gun models work.
group: Start
order: 3
---

Names mean the same on every gun, so code written for one works for the others. Not every gun has every animation or socket. The [JSON file](/docs/files) of a gun lists both.

## Animations

These are the common ones. Some guns have more, and their JSON file lists them all.

| Name | What happens |
| --- | --- |
| `idle` | The gun at rest |
| `fire` | One shot |
| `fire_auto` | Automatic fire, made to loop. Holds one shot. |
| `fire_last` | The last round |
| `fire_double_action`, `fire_single_action` | One shot with the hammer down, or with the hammer cocked. A gun has only one of them, because its `fire` is the other. |
| `dry_fire` | Trigger pulled on an empty gun |
| `reload` | Reload, such as a magazine change with a round still in the chamber |
| `reload_empty` | Reload after the last round |
| `magazine_out`, `magazine_in` | The two halves of `reload`. In between, the magazine is away from the gun: hide or drop it there. |
| `reload_start`, `reload_loop`, `reload_end` | Shotguns: one `reload_loop` for each shell |
| `pump`, `fire_pump` | Pump shotguns: the pump alone, or a shot and the pump |
| `action_open`, `action_close` | The two halves of `pump` |
| `cylinder_open`, `eject`, `cylinder_close` | Revolvers: the steps of a reload |
| `charge` | Charging handle or slide pulled by hand |
| `bolt_lock`, `bolt_release` | Bolt locked open, then let go. Pistols: `slide_lock`, `slide_release` |
| `hammer_cock`, `decock` | Hammer cocked, or let down without a shot |
| `safety_on`, `safety_off` | Safety |
| `select_semi`, `select_auto` | Fire selector |
| `stock_extend`, `stock_retract` | Sliding stock |
| `stock_unfold`, `stock_fold` | Folding stock |
| `sight_raise`, `sight_fold` | Folding sights |
| `sight_next`, `sight_previous` | Rear sight set for another distance |
| `inspect` | A look into the chamber or cylinder. On the P90 and the Desert Eagle, a look at the magazine. |
| `ammo_count` | Not a movement: sets the visible rounds, see below |

Only the gun moves. Recoil of the whole weapon, hands, camera, sound and effects are up to your game.

**Speed.** The 3D view on this site plays the animations at their own speed, and only slows down triggers, small levers and `ammo_count`.

**Loops.** Repeat `fire_auto`, and on shotguns `reload_loop` once per shell. Play the others once. A glTF file can't store this, so set it in your engine.

**Automatic fire.** Play `trigger_pull`, repeat `fire_auto`, then play `trigger_release`. On the Sturmgewehr 44, play `fire_auto_first` once before the loop: it opens the dust cover.

**Parts that stay in place.** Except for `ammo_count`, every animation sets every part of the gun, so firing also unfolds a folded stock. To keep a part where it is, leave its bone out when you play the next animation.

## Visible rounds

Guns with rounds you can see in the magazine have `ammo_count`. Don't play it. Jump to the time **rounds / 120** and stop there: ten rounds are at 10 / 120 = 0.083 seconds. In three.js, use `Math.fround(rounds / 120)`, or it can show one round too few.

It moves only the rounds and the follower below them, so you can put it on top of any other animation.

Some closed magazines have only the top rounds modeled, so those guns look the same until the last few.

If the number is slightly wrong, your engine imported the animation at a lower frame rate. Import it at 120 frames per second.

## Sockets

A socket is a bone without any mesh. Attach your object to it and it follows the gun. At rest its axes match the gun: the muzzle side is forward and up is up. Only `socket_aim` can be tilted a little, to look along the sights.

| Name | Where |
| --- | --- |
| `socket_grip` | Firing hand, also the origin of the gun |
| `socket_support` | Other hand; follows a pump or folding grip |
| `socket_muzzle` | Muzzle flash, suppressor, start of the shot |
| `socket_ejection` | Where empty cases come out |
| `socket_magazine` | The magazine |
| `socket_aim` | Position of the eye when aiming |
| `socket_front_sight`, `socket_rear_sight` | Sights |
| `socket_optic`, `socket_rail_top` | Optics |
| `socket_rail_left`, `socket_rail_right` | Lights and lasers |
| `socket_underbarrel` | Foregrip |
| `socket_loading_port` | Where shells go into a shotgun. The KSG also has `socket_loading_port_left` and `socket_loading_port_right`, one for each tube. |
| `socket_cylinder` | The cylinder of a revolver |
| `socket_bipod` | The bipod of the FAMAS |
| `socket_stock` | Stock |
| `socket_sling_front`, `socket_sling_rear` | Sling |

All guns have `socket_grip`, `socket_support`, `socket_muzzle` and `socket_aim`. The others are there only when the real gun has such a place.
