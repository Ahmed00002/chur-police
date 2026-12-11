import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3001;
createApp().http.listen(port, () => console.log(`Chor Police server: http://localhost:${port}`));
