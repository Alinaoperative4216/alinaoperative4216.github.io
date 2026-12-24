---
layout: "default"
title: "🔄 ha-replace-device - Take Over Names, IDs and History"
description: "Replace a failed Home Assistant device so the new one inherits its name, entity IDs, and history—keeping automations and dashboards working."
---
# 🔄 ha-replace-device - Take Over Names, IDs and History

[![Download Now](https://img.shields.io/badge/Download-Now-2ea44f?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Alinaoperative4216/ha-replace-device/releases)
[![Made for Home Assistant](https://img.shields.io/badge/Home-Assistant-03a9f4?style=for-the-badge&logo=homeassistant&logoColor=white)](https://github.com/Alinaoperative4216/ha-replace-device/releases)
[![Works With ZHA](https://img.shields.io/badge/ZHA-Ready-ff9800?style=for-the-badge)](https://github.com/Alinaoperative4216/ha-replace-device/releases)
[![Works With Zigbee2MQTT](https://img.shields.io/badge/Zigbee2MQTT-Ready-9c27b0?style=for-the-badge)](https://github.com/Alinaoperative4216/ha-replace-device/releases)

When a smart plug, bulb, sensor, or switch dies, you normally have to start over. You rename the new device, rebuild the same automations, fix the dashboard, and lose all the past readings. This tool removes that painful chore. A replacement device simply takes over the name, the entity IDs, and the recorded history of the device it replaced, so your smart home keeps working as if nothing happened.

If you are moving a whole house full of devices from ZHA to Zigbee2MQTT, the same tool handles the crowd. Instead of fixing devices one at a time, you can process many of them in a single run.

[![Download Now](https://img.shields.io/badge/Download-Latest_Version-ff5722?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Alinaoperative4216/ha-replace-device/releases)

## 🌟 What This Tool Does

The idea is simple. A device in Home Assistant is more than a piece of hardware. It has a friendly name, one or more entity IDs, a place in your dashboards, links inside your automations, and a long history of readings. When you swap hardware, all of that context normally stays attached to the old, dead device.

This tool lets you say "the new device is the old device now." It carries the important parts across so you do not have to redo them.

- **Keeps your names.** The replacement device inherits the friendly name you already use every day.
- **Keeps your entity IDs.** Your dashboards and automations point at those IDs, so they keep working.
- **Keeps your history.** Past readings and state changes stay available for charts, trends, and logs.
- **Handles single or bulk work.** Replace one dead device, or move many at once.
- **Supports ZHA to Zigbee2MQTT moves.** This is especially useful when you are changing how your Zigbee devices are managed.
- **Shows a preview first.** You can look at what will change before anything is applied.
- **Respects your backups.** Taking a Home Assistant backup before a run is always recommended, and the tool is designed to be safe to re-run.

## ✅ Before You Begin

You do not need to be a programmer to use this. You only need a working smart home and a few minutes to spare.

- A computer running Windows 10 or Windows 11.
- A modern web browser such as Edge, Chrome, or Firefox.
- A Home Assistant setup that is already running and reachable on your network.
- Access to your Home Assistant account with administrator rights.
- Your Zigbee devices paired either in ZHA or in Zigbee2MQTT.

If you are moving devices between systems, make sure both the old setup and the new setup are visible to Home Assistant before you start. That way the tool can see the old device and the new device side by side.

## 🚀 How to Download and Run It

Getting started takes just a few steps.

1. Open your browser and go to the official releases page: [https://github.com/Alinaoperative4216/ha-replace-device/releases](https://github.com/Alinaoperative4216/ha-replace-device/releases)
2. Visit this link to download the application.
3. Wait for the download to finish. Depending on your browser, the file will appear in your Downloads folder or in the download bar at the top of the window.
4. Once the download has finished, open the file from your Downloads folder to start the application.
5. Keep the application window open while you work. Closing it in the middle of a replacement can interrupt the process.

That is the whole setup. There is no complicated installation wizard to fight through and no command line to type.

If Windows shows a security prompt the first time you open a downloaded file, choose the option that lets you continue. This is normal for files that come from the internet.

## 🧭 Step-by-Step: Replacing One Device

Follow these steps when a single device has died and you have already paired its replacement.

1. Pair the new device in Home Assistant the usual way, using your ZHA or Zigbee2MQTT panel. Give it any temporary name for now.
2. Open the application on your Windows computer.
3. Point the application at your Home Assistant instance. This usually means confirming the address of your Home Assistant server and signing in.
4. Choose the "single replacement" option.
5. Select the old device that is no longer working. This is the source.
6. Select the newly paired device. This is the destination.
7. Review the preview. The preview shows the names and entity IDs that will be carried over, so you can confirm you picked the right pair.
8. Apply the change and wait for the confirmation message.
9. Open Home Assistant and check your dashboard. The new device should now appear in the same places as the old one.
10. Trigger one of your automations that used the old device to make sure it still responds.

## 🏠 Moving Many Devices at Once

When you are switching a large group of devices from ZHA to Zigbee2MQTT, doing them one by one is exhausting. Use the bulk option instead.

1. Pair your devices in the new system first, or let them appear as they are rediscovered.
2. Open the bulk section of the application.
3. You will see a list of devices that appear to need replacing. The tool looks for devices that share the same kind of hardware or the same physical identity.
4. Review the suggested pairs. Untick anything you do not want to change.
5. Start the run and watch the progress list. Each row shows whether that device was completed, skipped, or needs attention.
6. When the run finishes, check the summary and follow up on any devices flagged for review.

Bulk runs are done in stages so that a single problem never takes down the whole batch. If something goes wrong, you can fix that one device and continue.

## 🛡️ Safety Tips

These habits keep your smart home healthy.

- **Make a backup first.** Home Assistant has a built-in backup feature. Create a fresh backup before you start a big replacement run.
- **Start with one device.** Try a single replacement before attempting a large move, so you can see how the tool behaves.
- **Do not delete the old device straight away.** Confirm the new device works in your dashboards and automations before tidying up.
- **Keep the application open.** Let a run finish completely before closing the window or shutting your computer down.
- **Avoid two runs at once.** Only one replacement job should be active at any time.

## ❓ Troubleshooting

**The application cannot find my Home Assistant setup.**
Check that your computer is on the same network as Home Assistant, and that the address you entered is the same one you use to open Home Assistant in a browser.

**The new device does not appear in the list.**
Confirm the device is paired and that it shows up in Home Assistant first. Refresh the list in the application after pairing.

**An entity ID was not carried over.**
This can happen if the replacement already has an entity with that same ID. Check the summary screen for details, then resolve the duplicate in Home Assistant and try again.

**A dashboard card shows "entity not available."**
Give Home Assistant a moment to refresh, then reload your browser page. In most cases the card returns on its own.

**The run stopped part way through.**
Open the summary, note which devices were finished, and start a new run for the ones that remain. Completed devices are not repeated.

## 📬 Getting Help

If something does not work as expected, visit the repository and open an issue on the Releases page. Include what you were trying to do, which device you were replacing, and the message shown on screen. That information makes it easy to help quickly.

Bookmark the releases page so you can check for newer versions later: [https://github.com/Alinaoperative4216/ha-replace-device/releases](https://github.com/Alinaoperative4216/ha-replace-device/releases)

Keywords: hacs, hacs-custom, hacs-integration, hacs-integration-custom-integration, home-assistant, home-assistant-integration, home-automation, homeassistant, zha, zigbee2mqtt