import type { Exemplos } from '../lib/classificador';

// Frases inventadas para o classificador aprender em inglês e em espanhol. As em português ficam no próprio classificador.
export const EXEMPLOS_EN: Exemplos = {
  saude: [
    'I need a medicine the clinic does not have and the doctor says it is urgent', 'requesting a hospital bed in intensive care for my mother', 'knee surgery request, on the waiting list for months',
    'the health plan refused the scan ordered by the doctor', 'my son is under treatment and the pharmacy ran out of medication', 'elderly patient needs home care and nursing',
    'insulin and test strips for diabetes', 'appointment with the specialist cancelled three times', 'medical report prescribes therapy for a child with autism',
    'ambulance transport for dialysis sessions', 'no vaccines and no nurse at the health center', 'wheelchair and prosthesis prescribed by the doctor',
  ],
  tributos: [
    'I got a vehicle tax bill for a car I already sold', 'I want to pay my tax debt in more installments', 'inheritance tax was calculated with the wrong amount',
    'tax exemption for a person with a disability', 'my name is listed for a debt I already paid', 'company disputes a sales tax fine',
    'refund of a tax I paid twice', 'I need a tax clearance certificate to close a deal', 'the installment slip expired and I cannot issue another',
    'charged a fee I do not recognize on my company', 'tax collection froze my bank account', 'discount on interest and fines to settle an overdue debt',
  ],
  servidor: [
    'I am a retired teacher and my pension came in lower this month', 'employee asks to count years of service for retirement', 'night shift bonus missing from my salary',
    'widow requests the survivor pension of a police officer', 'unused leave before retiring', 'approved in the public service exam and waiting to be appointed',
    'review of vacation pay and the yearly bonus', 'allowance cut from my paycheck without notice', 'staff member asks for reduced hours to care for a child',
    'disciplinary process against an employee for absences', 'career promotion delayed since last year', 'pension deduction above the correct rate on my salary',
  ],
  cidade: [
    'huge hole in the street in front of my house caused an accident', 'the lamp post fell and the street has had no power for a week', 'the neighbor construction opened cracks in my wall',
    'open sewage near the neighborhood school', 'the closed bridge leaves residents isolated when it rains', 'empty lot collecting garbage and mosquitoes',
    'my house is being expropriated to build a road', 'broken sidewalk blocks people from passing', 'hillside at risk of landslide behind the houses',
    'large tree about to fall on the power lines', 'illegal building in a protected area', 'no water in the community since Sunday',
  ],
  contratos: [
    'the company won the tender and has not signed the contract yet', 'supplier late delivering the computers we purchased', 'price adjustment of the cleaning contract',
    'review of the bidding notice to buy office supplies', 'extension of the security services contract', 'company challenges being disqualified from the bidding',
    'penalty for the contractor over services not delivered', 'emergency purchase without a tender', 'supplier invoice was not paid by the agency',
    'amendment to add new services to the contract', 'termination because the outsourced company broke the contract', 'price research with three suppliers for the purchase',
  ],
};

export const EXEMPLOS_ES: Exemplos = {
  saude: [
    'necesito un medicamento que no hay en el centro de salud y el médico dice que es urgente', 'solicito una cama de internación en el hospital para mi madre', 'pedido de cirugía de rodilla, llevo meses en lista de espera',
    'el seguro negó la resonancia indicada por el médico', 'mi hijo sigue un tratamiento y el remedio se acabó en la farmacia', 'paciente mayor necesita cuidados en casa',
    'insulina y tiras para la diabetes', 'consulta con el especialista cancelada tres veces', 'el informe médico indica terapia para un niño con autismo',
    'ambulancia para las sesiones de diálisis', 'faltan vacunas y enfermeros en el centro de salud', 'silla de ruedas y prótesis recetadas por el médico',
  ],
  tributos: [
    'me cobran el impuesto de un auto que ya vendí', 'quiero pagar la deuda en más cuotas', 'el impuesto de la herencia se calculó con un valor equivocado',
    'exención de impuesto para persona con discapacidad', 'mi nombre figura por una deuda que ya pagué', 'la empresa reclama una multa del impuesto sobre ventas',
    'devolución del impuesto que pagué dos veces', 'necesito el certificado de deudas para cerrar un negocio', 'la cuota venció y no logro generar otra',
    'cobro de una tasa que no reconozco en mi empresa', 'embargo de mi cuenta bancaria por deudas fiscales', 'descuento de intereses y multa para saldar una deuda atrasada',
  ],
  servidor: [
    'soy maestra jubilada y mi pensión vino más baja este mes', 'el funcionario pide contar los años de servicio para la jubilación', 'no recibí el adicional nocturno en el salario',
    'viuda solicita la pensión de un policía', 'licencia no usada antes de jubilarse', 'aprobé el concurso público y espero el nombramiento',
    'revisión del aguinaldo y de las vacaciones', 'me quitaron un bono del recibo de sueldo sin aviso', 'funcionaria pide reducción de jornada para cuidar a su hijo',
    'proceso disciplinario contra un empleado por faltas', 'ascenso en la carrera atrasado desde el año pasado', 'descuento de jubilación mayor al correcto en el sueldo',
  ],
  cidade: [
    'pozo enorme en la calle de mi casa causó un accidente', 'se cayó un poste y la calle está sin luz hace una semana', 'la obra del vecino abrió grietas en mi pared',
    'aguas negras cerca de la escuela del barrio', 'puente cerrado deja vecinos aislados cuando llueve', 'terreno abandonado junta basura y mosquitos',
    'expropiación de mi casa para construir una carretera', 'la vereda rota impide el paso', 'ladera con riesgo de derrumbe detrás de las casas',
    'un árbol grande está por caer sobre los cables', 'construcción ilegal en un área protegida', 'falta agua en la comunidad desde el domingo',
  ],
  contratos: [
    'la empresa ganó la licitación y todavía no firmó el contrato', 'el proveedor se atrasó con la entrega de las computadoras compradas', 'ajuste de precio del contrato de limpieza',
    'análisis del pliego para comprar material de oficina', 'prórroga del contrato de vigilancia', 'la empresa cuestiona su descalificación en la licitación',
    'multa a la contratista por servicio no ejecutado', 'compra de emergencia sin licitación', 'la factura del proveedor no fue pagada',
    'adenda para incluir nuevos servicios en el contrato', 'rescisión del contrato por incumplimiento de la empresa', 'comparación de precios con tres proveedores para la compra',
  ],
};

export const COMUNS_EN = 'the and for not has have had was were are but with from this that they their them his her him our ours you your mine its she out get got one two does did been being who what when where which will would could can cannot don doesn didn isn wasn want need request requesting please hello thank thanks good morning afternoon evening last year month week day since after before already still very more over under into about above than then there here just also because left came come'.split(' ');
export const COMUNS_ES = 'el la los las un una unos unas de del al en por para con sin y e o u que se su sus mi mis tu tus me te le les lo nos ya no si es son era fue fui soy estoy esta este esto estas estos estan estamos hay muy mas menos cuando desde hasta antes despues tambien porque como donde cual quien hola buenos buenas dias tardes noches gracias favor quiero necesito solicito pido pide pedido ano mes semana dia pasado todavia sobre entre otro otra hace llevo tengo tiene siguen dejo vino'.split(' ');
