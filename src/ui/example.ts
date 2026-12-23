import type { Language } from "../i18n/language";

// Fictional orders. Each line shows one problem, and the line endings are mixed on purpose.
const fr = [
  "Référence;Client;Ville;Montant;Téléphone;Note",
  "00127;Société Éclair;Orléans;1 234,50;+33639980001;Livré",
  '00128;Mme Müller;Besançon;89,90;+33639980002;"Rappeler avant midi\nou laisser un message"',
  "00129;SociÃ©tÃ© du Port;BÃ©ziers;450,00;+33639980003;Payé",
  '00130;"Garage "Le Relais"";Nîmes;78,25;+33639980004;Devis envoyé',
  "00131;Atelier Lune;Tours;1250.75;+33639980005;Payé",
  "00132;Boulangerie Petit;Lyon;64,00;+33639980006;Pain; viennoiseries",
  "00133;Menuiserie\nRoux;Dijon;310,00;+33639980007;À livrer",
  '00134;"Fleurs du Parc;Nantes;45,10;+33639980008;Facture à refaire',
  '00135;"Café Central";Metz;120,00;+33639980009;Livré',
];
const en = [
  "Reference,Customer,City,Amount,Phone,Note",
  '00127,Café Bright,Boston,"1,234.50",+12025550101,Delivered',
  '00128,Ms Müller,Denver,89.90,+12025550102,"Call before noon\nor leave a message"',
  "00129,CafÃ© du Port,MontrÃ©al,450.00,+12025550103,Paid",
  '00130,"Garage "The Relay"",Austin,78.25,+12025550104,Quote sent',
  '00131,Moon Workshop,Tampa,"1250,75",+12025550105,Paid',
  "00132,Little Bakery,Dallas,64.00,+12025550106,Bread, pastries",
  "00133,Reed\nCarpentry,Omaha,310.00,+12025550107,To deliver",
  '00134,"Park Flowers,Chicago,45.10,+12025550108,Invoice to redo',
  '00135,"Central Café",Miami,120.00,+12025550109,Delivered',
];

export function exampleFile(language: Language) {
  const lines = language === "fr" ? fr : en;
  const text = lines.map((line, index) => line + (index < 6 ? "\r\n" : "\n")).join("");
  return new File([text], language === "fr" ? "commandes.csv" : "orders.csv");
}
