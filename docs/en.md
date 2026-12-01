# Klereo

Monitor and control your Klereo Connect pool from Gladys: water temperature, pH, redox, filter pressure, filtration, lights, heating and auxiliaries.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Klereo** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **Login** and **Password**: those of your Klereo Connect account (connect.klereo.fr). The password is stored as a secret and only its SHA-1 digest is sent to Klereo, like the Klereo web app does.
- **Refresh interval**: how often the pool is read, in seconds. Klereo refreshes its data every 10 minutes and warns that faster pollers can be banned, so 600 s is the minimum.

Click **Test the connection** to check the account. The integration needs an Internet connection (cloud only): Klereo Connect has no local API.

## Usage

Go to **Discovery** and add your pool: one device per pool, with

- read-only sensors: water temperature, air temperature, technical room temperature, pH, redox and filter pressure (those your box has);
- switches: lighting, filtration, heating and auxiliaries. A switch sets the output to manual on or off. The pH corrector, disinfectant, flocculant and hybrid disinfectant outputs are read-only: Klereo refuses to command them below a professional account.

## Scenes and dashboards

- **Trigger "Pool alert raised"**: fired when Klereo reports a new alert. Filter by pool and alert code; variables `code` and `pool_name`.
- **Action "Switch a pool output"**: turns lighting, filtration, heating or an auxiliary on or off; output `applied`.
- **Action "Refresh a pool"**: reads the pool now (at most once a minute); output `probes`.
- **Widget "Pool status"**: water temperature, pH and redox (live), filtration, alert count, a lights button and a refresh button. Pick the pool in the widget settings.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-klereo/issues).

This integration is not affiliated with Klereo; it uses the same cloud protocol as the Klereo Connect web app.
