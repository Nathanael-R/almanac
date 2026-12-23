def get_weather(city):
    data = {"Lagos": "31 °C, humid", "Oslo": "-4 °C, snow", "Lima": "22 °C, cloudy"}
    if city not in data: raise ValueError(f"No weather for {city!r}. Known cities: {', '.join(data)}")
    return data[city]
TOOLS = {"get_weather": {"description": "Current weather for one city.", "inputSchema": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}, "run": get_weather}}
