import { GoogleGenAI, Type } from "@google/genai";
import { BossData, AttackType } from "../types";

const SYSTEM_INSTRUCTION = `
You are a creative game designer for a high-intensity "Boss Rush" arena game. 
Your job is to create unique, challenging, and thematic boss characters.
The bosses should have a mix of biological and mechanical traits, or mythical and sci-fi elements.
Return the data in strict JSON format.
`;

export const generateBossProfile = async (): Promise<BossData> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          visualDescription: { type: Type.STRING, description: "A detailed visual description for an image generator to create a top-down pixel art sprite." },
          maxHp: { type: Type.NUMBER, description: "Between 2000 and 5000" },
          speed: { type: Type.NUMBER, description: "Between 1 and 4" },
          weakness: { type: Type.STRING },
          attacks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                type: { type: Type.STRING, enum: [AttackType.SPREAD, AttackType.DIRECT, AttackType.CHARGE, AttackType.AOE, AttackType.BEAM] },
                damage: { type: Type.NUMBER, description: "Between 10 and 30" },
                cooldown: { type: Type.NUMBER, description: "Cooldown in milliseconds, between 1000 and 5000" },
                color: { type: Type.STRING, description: "Hex color code" },
                warningMessage: { type: Type.STRING, description: "Short text to display before attack" }
              },
              required: ["name", "type", "damage", "cooldown", "color", "warningMessage"]
            }
          }
        },
        required: ["name", "title", "description", "visualDescription", "maxHp", "speed", "weakness", "attacks"]
      }
    },
    contents: [
      {
        role: "user",
        parts: [{ text: "Create a new boss. Be creative with the theme (e.g., Cyber-Necromancer, Deep Sea Mecha, Glitch Entity)." }]
      }
    ]
  });

  const text = response.text;
  if (!text) throw new Error("No text returned from Gemini");
  
  return JSON.parse(text) as BossData;
};

export const generateBossSprite = async (visualDescription: string): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Using gemini-2.5-flash-image as requested for standard generation
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: {
      parts: [
        {
          text: `Generate a high contrast, pixel art style sprite of: ${visualDescription}. 
          The background must be solid black #000000. 
          The view should be top-down or isometric suitable for a 2D shooter game. 
          The entity should be centered and fill about 70% of the frame.`
        }
      ]
    }
  });

  // Extract the image from parts
  const parts = response.candidates?.[0]?.content?.parts;
  if (parts) {
    for (const part of parts) {
      if (part.inlineData && part.inlineData.data) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
  }
  
  throw new Error("No image generated");
};
