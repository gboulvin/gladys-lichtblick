# LichtBlick

Contracts and dynamic electricity prices from LichtBlick, quarter by quarter.

## Installation

In Gladys, open **Integrations**, then the external integrations store. Search for **LichtBlick** and click **Install**. Wait for the container to start.

## Configuration

Open the **Configuration** tab and enter the e-mail and password of your LichtBlick customer account (Germany only). Use **Test the LichtBlick login** to check them. Optional settings: a contract number (empty = every electricity contract), the cheap price threshold in EUR/kWh and the refresh interval.

The integration uses the same cloud service as the LichtBlick app. It is unofficial and LichtBlick may change it at any time. Your password stays in the integration container and is never logged.

## Usage

Each electricity contract becomes a device with six price sensors in EUR/kWh: current price, next price, average, lowest and highest price of today, and average of tomorrow (available once LichtBlick publishes tomorrow's prices, usually in the afternoon). Prices are read every 15 minutes by default.

## Scenes and dashboards

**Triggers:** _Price below threshold_ (the current price just dropped under your threshold) and _Tomorrow's prices available_.

**Action:** _Refresh the prices_ reads the prices now and returns the current price and the number of slots.

**Widget:** _Electricity prices_ shows the current and next price and the lowest and highest price of the day.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-lichtblick/issues).
